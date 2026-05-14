'use client'

import { useState, useRef } from 'react'
import { addMessage, compressImage, getRandomAvatar } from '@/lib/guestbook-store'

export default function CustomRequestPanel() {
  const [isOpen, setIsOpen] = useState(false)
  const [content, setContent] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    if (images.length >= 3) {
      alert('最多上传3张图片')
      return
    }
    const remaining = 3 - images.length
    const filesToProcess = Array.from(files).slice(0, remaining)
    try {
      const compressed = await Promise.all(filesToProcess.map(f => compressImage(f)))
      setImages(prev => [...prev, ...compressed])
    } catch {
      alert('图片处理失败')
    }
  }

  const handleSubmit = async () => {
    if (!content.trim()) {
      alert('请描述你想要的壁纸')
      return
    }
    setIsSubmitting(true)
    try {
      const message = addMessage({
        content: content.trim(),
        images,
        author: '定制友友',
        avatar: getRandomAvatar(),
        isCustomRequest: true
      })
      if (message) {
        setContent('')
        setImages([])
        setIsOpen(false)
        // 滚动到留言区展示
        const guestbook = document.getElementById('guestbook-section')
        if (guestbook) {
          guestbook.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
        // 触发 GuestBook 刷新 - 使用自定义事件
        window.dispatchEvent(new CustomEvent('guestbook-refresh'))
      } else {
        alert('提交失败，存储空间可能不足')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      {/* 侧边栏里的按钮 */}
      <div className="card-base p-3">
        <button
          onClick={() => setIsOpen(true)}
          className="w-full py-3 px-4 bg-gradient-to-r from-fg-gold to-yellow-500 text-fg-bg font-bold rounded-lg hover:shadow-lg hover:shadow-fg-gold/30 transition-all active:scale-95 flex items-center justify-center gap-2 text-lg"
        >
          🎨 个性化定制
        </button>
      </div>

      {/* 模态框 */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setIsOpen(false)}>
          <div className="bg-fg-card rounded-2xl p-6 max-w-md w-full shadow-2xl border border-fg-border" onClick={e => e.stopPropagation()}>
            {/* 头部 */}
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-fg-text flex items-center gap-2">
                <span className="text-2xl">🎨</span> 个性化定制
              </h3>
              <button onClick={() => setIsOpen(false)} className="text-fg-text-secondary hover:text-fg-text transition-colors text-2xl leading-none">&times;</button>
            </div>

            <p className="text-fg-text-secondary text-sm mb-4">想要专属壁纸？告诉我们你的想法 ✨</p>

            {/* 想法输入 */}
            <div className="mb-4">
              <label className="block text-fg-text font-medium mb-2">你的想法</label>
              <textarea
                value={content}
                onChange={e => setContent(e.target.value)}
                placeholder="描述你想要的壁纸风格、元素、色调..."
                className="w-full h-28 px-3 py-2 bg-fg-bg border border-fg-border rounded-lg text-fg-text resize-none focus:outline-none focus:border-fg-gold/50 placeholder-fg-text-secondary/50"
                maxLength={500}
              />
            </div>

            {/* 参考图片 */}
            <div className="mb-5">
              <label className="block text-fg-text font-medium mb-2">参考图片（可选）</label>
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                multiple
                onChange={e => handleImageUpload(e.target.files)}
                className="hidden"
              />
              <div className="flex flex-wrap gap-2">
                {images.map((img, idx) => (
                  <div key={idx} className="relative group">
                    <img src={img} alt="" className="w-20 h-20 object-cover rounded-lg border border-fg-border" />
                    <button
                      onClick={() => setImages(prev => prev.filter((_, i) => i !== idx))}
                      className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >✕</button>
                  </div>
                ))}
                {images.length < 3 && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-20 h-20 border-2 border-dashed border-fg-border rounded-lg flex items-center justify-center text-fg-text-secondary hover:border-fg-gold/50 hover:text-fg-gold transition-colors"
                  >
                    <span className="text-2xl">+</span>
                  </button>
                )}
              </div>
            </div>

            {/* 提交按钮 */}
            <button
              onClick={handleSubmit}
              disabled={isSubmitting || !content.trim()}
              className="w-full py-3 bg-gradient-to-r from-fg-gold to-yellow-500 text-fg-bg font-bold rounded-lg hover:shadow-lg hover:shadow-fg-gold/30 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-lg"
            >
              {isSubmitting ? '提交中...' : '提交定制需求'}
            </button>
            <p className="text-center text-fg-text-secondary text-xs mt-2">提交后将展示在留言区，我们会尽快回复</p>
          </div>
        </div>
      )}
    </>
  )
}
