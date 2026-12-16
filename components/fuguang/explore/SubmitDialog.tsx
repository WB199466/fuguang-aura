'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { ApiError, submitWallpaper } from '@/lib/fuguang/client/api'
import { trapTabKey } from '@/lib/fuguang/client/focus'
import { charLength, isValidEmail, isValidHttpLink } from '@/lib/fuguang/client/ui'
import { CloseIcon } from './Icons'

interface SubmitDialogProps {
  open: boolean
  onClose: () => void
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void
}

type FieldName = 'name' | 'email' | 'link' | 'note'

const NAME_MAX = 40
const EMAIL_MAX = 120
const LINK_MAX = 300
const NOTE_MAX = 1000

const FIELD_IDS: Record<FieldName, string> = {
  name: 'submitName',
  email: 'submitEmail',
  link: 'submitLink',
  note: 'submitNote',
}

/**
 * 投稿弹层（原生 `<dialog>`）。
 * - 前端校验必填称呼与邮箱格式；提交 POST /api/submissions。
 * - 含蜜罐字段 website（真人不可见，机器人填写后服务端静默丢弃）。
 * - 成功与失败均保留在弹层内：成功切到回执视图，失败在 role=alert 区域用中文说明。
 */
export function SubmitDialog({ open, onClose, onToast }: SubmitDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const successRef = useRef<HTMLButtonElement>(null)
  const timerRef = useRef<number | null>(null)
  /** 打开投稿弹层前的焦点元素；关闭后归还。若它已被隐藏（如移动菜单投稿），回退到菜单按钮。 */
  const triggerRef = useRef<HTMLElement | null>(null)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')
  const [website, setWebsite] = useState('')
  const [error, setError] = useState('')
  const [invalidField, setInvalidField] = useState<FieldName | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const reset = useCallback(() => {
    setName('')
    setEmail('')
    setLink('')
    setNote('')
    setWebsite('')
    setError('')
    setInvalidField(null)
    setSubmitting(false)
    setSubmitted(false)
  }, [])

  /* 打开：复位 → showModal → 加滚动锁 → 60ms 后聚焦称呼输入框。 */
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open) {
      reset()
      if (!dialog.open) {
        const active = document.activeElement
        triggerRef.current =
          active instanceof HTMLElement && active !== document.body ? active : null
        dialog.showModal()
      }
      document.documentElement.classList.add('fg-scroll-locked')
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        nameRef.current?.focus({ preventScroll: true })
      }, 60)
    } else if (dialog.open) {
      dialog.close()
    }
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [open, reset])

  /* 卸载清理。 */
  useEffect(
    () => () => {
      document.documentElement.classList.remove('fg-scroll-locked')
    },
    [],
  )

  const handleNativeClose = () => {
    document.documentElement.classList.remove('fg-scroll-locked')
    if (open) onClose()
    const trigger = triggerRef.current
    triggerRef.current = null
    window.requestAnimationFrame(() => {
      const visibleTrigger =
        trigger && trigger.isConnected && trigger.getClientRects().length > 0 ? trigger : null
      const fallback = document.getElementById('menuToggle')
      const target =
        visibleTrigger ?? (fallback && fallback.getClientRects().length > 0 ? fallback : null)
      target?.focus({ preventScroll: true })
    })
  }

  const handleDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target !== event.currentTarget) return
    const rect = event.currentTarget.getBoundingClientRect()
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    if (outside) onClose()
  }

  /* Tab / Shift+Tab 在弹层内循环，焦点不离开模态框。 */
  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    trapTabKey(dialogRef.current, event)
  }

  const focusField = (field: FieldName | null) => {
    if (!field) return
    const el = document.getElementById(FIELD_IDS[field])
    if (el instanceof HTMLElement) el.focus({ preventScroll: true })
  }

  const validate = (): { field: FieldName | null; message: string } => {
    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    const trimmedLink = link.trim()
    const trimmedNote = note.trim()
    if (!trimmedName) return { field: 'name', message: '请先留下你的称呼。' }
    if (charLength(trimmedName) > NAME_MAX) return { field: 'name', message: `称呼最多 ${NAME_MAX} 个字。` }
    if (!trimmedEmail) return { field: 'email', message: '请留下邮箱，方便我们回复你。' }
    if (charLength(trimmedEmail) > EMAIL_MAX || !isValidEmail(trimmedEmail)) {
      return { field: 'email', message: '邮箱看起来不太对，请检查一下。' }
    }
    if (trimmedLink && (charLength(trimmedLink) > LINK_MAX || !isValidHttpLink(trimmedLink))) {
      return { field: 'link', message: '作品链接需要以 http:// 或 https:// 开头，且不超过 300 字。' }
    }
    if (trimmedNote && charLength(trimmedNote) > NOTE_MAX) {
      return { field: 'note', message: `想说的话请控制在 ${NOTE_MAX} 字以内。` }
    }
    return { field: null, message: '' }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    const result = validate()
    if (result.field) {
      setError(result.message)
      setInvalidField(result.field)
      focusField(result.field)
      return
    }
    setError('')
    setInvalidField(null)
    setSubmitting(true)
    try {
      const trimmedLink = link.trim()
      const trimmedNote = note.trim()
      await submitWallpaper({
        name: name.trim(),
        email: email.trim(),
        ...(trimmedLink ? { link: trimmedLink } : {}),
        ...(trimmedNote ? { note: trimmedNote } : {}),
        website,
      })
      setSubmitted(true)
      onToast('投稿已收到，谢谢你。', 'success')
      window.setTimeout(() => successRef.current?.focus({ preventScroll: true }), 40)
    } catch (err) {
      if (err instanceof ApiError) {
        let fallbackField: FieldName | null = null
        if (err.fields) {
          const first = (['name', 'email', 'link', 'note'] as FieldName[]).find((key) => err.fields?.[key])
          if (first) {
            fallbackField = first
            setError(err.fields[first] ?? err.message)
          }
        }
        if (!fallbackField) setError(err.message)
        setInvalidField(fallbackField)
        if (fallbackField) focusField(fallbackField)
      } else {
        setError('服务暂时不可用，请稍后再试。')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const clearError = (field: FieldName) => {
    if (invalidField === field) {
      setInvalidField(null)
      setError('')
    }
  }

  const noteLength = charLength(note)

  return (
    <dialog
      className="mini-dialog"
      id="submitDialog"
      ref={dialogRef}
      aria-labelledby="submitTitle"
      aria-modal="true"
      onClose={handleNativeClose}
      onClick={handleDialogClick}
      onKeyDown={handleKeyDown}
    >
      <button
        className="wd-close"
        id="submitClose"
        type="button"
        aria-label="关闭投稿窗口"
        onClick={onClose}
      >
        <CloseIcon />
      </button>

      {!submitted ? (
        <div id="submitIntro">
          <p className="eyebrow">
            投稿 <i>·</i> CALL FOR WALLPAPERS
          </p>
          <h2 id="submitTitle">
            把你的一屏好风景，
            <br />
            挂上这面墙。
          </h2>
          <p className="mini-lead">
            欢迎投递原创壁纸、摄影或插画。留下联络方式，我们会认真看每一份投稿，并在合适的时候通过邮箱联系你。
          </p>
          <form id="submitForm" noValidate onSubmit={handleSubmit}>
            <label className="form-field" htmlFor="submitName">
              <span>
                怎么称呼你 <em>必填</em>
              </span>
              <input
                ref={nameRef}
                id="submitName"
                name="name"
                type="text"
                placeholder="你的昵称"
                autoComplete="name"
                maxLength={NAME_MAX}
                value={name}
                aria-invalid={invalidField === 'name' || undefined}
                aria-describedby={error ? 'submitError' : undefined}
                onChange={(event) => {
                  setName(event.target.value)
                  clearError('name')
                }}
              />
            </label>
            <label className="form-field" htmlFor="submitEmail">
              <span>
                邮箱 <em>必填，用于回信</em>
              </span>
              <input
                id="submitEmail"
                name="email"
                type="email"
                placeholder="name@example.com"
                autoComplete="email"
                maxLength={EMAIL_MAX}
                value={email}
                aria-invalid={invalidField === 'email' || undefined}
                aria-describedby={error ? 'submitError' : undefined}
                onChange={(event) => {
                  setEmail(event.target.value)
                  clearError('email')
                }}
              />
            </label>
            <label className="form-field" htmlFor="submitLink">
              <span>
                作品链接或一句话自荐 <em>选填</em>
              </span>
              <input
                id="submitLink"
                name="link"
                type="text"
                placeholder="作品地址、社交主页，或者简单介绍一下它…"
                maxLength={LINK_MAX}
                value={link}
                aria-invalid={invalidField === 'link' || undefined}
                aria-describedby={error ? 'submitError' : undefined}
                onChange={(event) => {
                  setLink(event.target.value)
                  clearError('link')
                }}
              />
            </label>
            <label className="form-field" htmlFor="submitNote">
              <span>
                想说的 <em>选填 · {noteLength} / {NOTE_MAX}</em>
              </span>
              <textarea
                id="submitNote"
                name="note"
                rows={3}
                placeholder="告诉我们它的故事，或者适合的手机 / 电脑使用场景…"
                maxLength={NOTE_MAX}
                value={note}
                aria-invalid={invalidField === 'note' || undefined}
                aria-describedby={error ? 'submitError' : undefined}
                onChange={(event) => {
                  setNote(event.target.value)
                  clearError('note')
                }}
              />
            </label>

            {/* 蜜罐字段：视觉隐藏、键盘不可达；正常人不会填写。 */}
            <label className="field-hp" htmlFor="submitWebsite" aria-hidden="true">
              网站
              <input
                id="submitWebsite"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />
            </label>

            <p className="form-error" id="submitError" role="alert" aria-live="assertive" hidden={!error}>
              {error}
            </p>
            <button className="btn-solid form-submit" id="submitSubmit" type="submit" disabled={submitting}>
              {submitting ? '正在投递…' : '投递壁纸'}
              <span aria-hidden="true">→</span>
            </button>
            <p className="submit-privacy">
              提交即表示同意我们通过邮箱与你联系；你的邮箱不会公开展示。也可
              <button type="button" className="text-link text-link--button" onClick={onClose}>
                先回到壁纸馆
              </button>
              。
            </p>
          </form>
        </div>
      ) : (
        <div id="submitSuccess" role="status" aria-live="polite">
          <p className="eyebrow">
            投稿成功 <i>·</i> RECEIVED
          </p>
          <h2>收到你的光。</h2>
          <p className="mini-lead">
            谢谢你愿意把作品分享给浮光宇宙。我们会认真看每一份投稿，如果合适，会在几个工作日内通过邮箱联系你。
          </p>
          <button
            className="btn-solid form-submit"
            id="submitDone"
            type="button"
            ref={successRef}
            onClick={onClose}
          >
            继续逛壁纸馆 <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </dialog>
  )
}
