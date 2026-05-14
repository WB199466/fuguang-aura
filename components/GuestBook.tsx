'use client'

import { useState, useEffect, useRef } from 'react'
import {
  GuestMessage,
  Reply,
  getAllMessages,
  addMessage,
  toggleLike,
  addReply,
  toggleReplyLike,
  appendContent,
  searchMessages,
  compressImage,
  getRandomAvatar,
  formatTime
} from '@/lib/guestbook-store'

const ITEMS_PER_PAGE = 15

export default function GuestBook() {
  const [messages, setMessages] = useState<GuestMessage[]>([])
  const [searchKeyword, setSearchKeyword] = useState('')
  const [filterCustom, setFilterCustom] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  
  // 新留言表单
  const [showForm, setShowForm] = useState(false)
  const [newContent, setNewContent] = useState('')
  const [newAuthor, setNewAuthor] = useState('')
  const [newImages, setNewImages] = useState<string[]>([])
  const [isCustomRequest, setIsCustomRequest] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  
  // 回复状态
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyContent, setReplyContent] = useState('')
  const [replyImages, setReplyImages] = useState<string[]>([])
  
  // 追评状态
  const [appendingTo, setAppendingTo] = useState<string | null>(null)
  const [appendContent, setAppendContent] = useState('')
  
  // 图片预览
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  
  // 文件 input ref
  const fileInputRef = useRef<HTMLInputElement>(null)
  const replyFileInputRef = useRef<HTMLInputElement>(null)

  // 初始化加载 + 监听自定义刷新事件
  useEffect(() => {
    loadMessages()
    
    const handleRefresh = () => {
      const allData = getAllMessages()
      allData.sort((a, b) => {
        if (a.isCustomRequest !== b.isCustomRequest) return b.isCustomRequest ? 1 : -1
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
      setMessages(allData)
      setCurrentPage(1)
    }
    
    window.addEventListener('guestbook-refresh', handleRefresh)
    return () => window.removeEventListener('guestbook-refresh', handleRefresh)
  }, [])

  const loadMessages = () => {
    setIsLoading(true)
    let data = searchKeyword ? searchMessages(searchKeyword) : getAllMessages()
    
    // 筛选定制需求
    if (filterCustom) {
      data = data.filter(m => m.isCustomRequest)
    }
    
    // 排序：定制需求优先，然后按时间倒序
    data.sort((a, b) => {
      if (a.isCustomRequest !== b.isCustomRequest) {
        return b.isCustomRequest ? 1 : -1
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
    
    setMessages(data)
    setCurrentPage(1)
    setIsLoading(false)
  }

  // 搜索
  useEffect(() => {
    loadMessages()
  }, [searchKeyword, filterCustom])

  // 分页计算
  const totalPages = Math.ceil(messages.length / ITEMS_PER_PAGE)
  const paginatedMessages = messages.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  )

  // 处理图片上传
  const handleImageUpload = async (files: FileList | null, isReply: boolean = false) => {
    if (!files || files.length === 0) return
    
    const maxImages = isReply ? 1 : 3
    const currentImages = isReply ? replyImages : newImages
    const setImages = isReply ? setReplyImages : setNewImages
    
    if (currentImages.length >= maxImages) {
      alert(isReply ? '回复最多1张图片' : '最多上传3张图片')
      return
    }
    
    const remaining = maxImages - currentImages.length
    const filesToProcess = Array.from(files).slice(0, remaining)
    
    try {
      const compressed = await Promise.all(
        filesToProcess.map(f => compressImage(f))
      )
      setImages([...currentImages, ...compressed])
    } catch {
      alert('图片处理失败，请重试')
    }
  }

  // 提交留言
  const handleSubmit = async () => {
    if (!newContent.trim()) {
      alert('请输入留言内容')
      return
    }
    
    setIsSubmitting(true)
    try {
      const message = addMessage({
        content: newContent.trim(),
        images: newImages,
        author: newAuthor.trim() || '匿名友友',
        avatar: getRandomAvatar(),
        isCustomRequest
      })
      
      if (message) {
        // 直接从 localStorage 获取并排序，不依赖 loadMessages 的闭包
        const allData = getAllMessages()
        allData.sort((a, b) => {
          if (a.isCustomRequest !== b.isCustomRequest) return b.isCustomRequest ? 1 : -1
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        })
        setMessages(allData)
        setCurrentPage(1)
        // 清空表单
        setNewContent('')
        setNewAuthor('')
        setNewImages([])
        setIsCustomRequest(false)
        setShowForm(false)
      } else {
        alert('留言保存失败，可能是存储空间不足')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  // 提交回复
  const handleSubmitReply = async (messageId: string) => {
    if (!replyContent.trim()) {
      alert('请输入回复内容')
      return
    }
    
    const reply = addReply(messageId, {
      content: replyContent.trim(),
      images: replyImages,
      author: newAuthor.trim() || '匿名友友',
      avatar: getRandomAvatar()
    })
    
    if (reply) {
      setMessages(prev => prev.map(m => 
        m.id === messageId ? { ...m, replies: [...m.replies, reply] } : m
      ))
      setReplyingTo(null)
      setReplyContent('')
      setReplyImages([])
    }
  }

  // 提交追评
  const handleSubmitAppend = async (messageId: string) => {
    if (!appendContent.trim()) {
      alert('请输入追评内容')
      return
    }
    
    const updated = appendContent(messageId, appendContent.trim())
    if (updated) {
      setMessages(prev => prev.map(m => m.id === messageId ? updated : m))
      setAppendingTo(null)
      setAppendContent('')
    }
  }

  // 点赞
  const handleToggleLike = (messageId: string) => {
    const updated = toggleLike(messageId)
    if (updated) {
      setMessages(prev => prev.map(m => m.id === messageId ? updated : m))
    }
  }

  // 回复点赞
  const handleToggleReplyLike = (messageId: string, replyId: string) => {
    const updated = toggleReplyLike(messageId, replyId)
    if (updated) {
      setMessages(prev => prev.map(m => m.id === messageId ? updated : m))
    }
  }

  return (
    <section id="guestbook-section" className="py-16 lg:pr-60">
      <div className="max-w-7xl mx-auto px-4">
        {/* 标题 */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-fg-text flex items-center">
            <span className="w-1 h-6 bg-fg-gold mr-3"></span>
            💬 友友留言
          </h2>
          <p className="text-fg-text-secondary mt-2 text-sm">记录美好，留住感动，欢迎留言~</p>
        </div>

        {/* 搜索和发布 */}
        <div className="mb-6 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          {/* 搜索框和筛选 */}
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative w-full sm:w-64">
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="搜索留言..."
                className="w-full px-4 py-2 bg-fg-card border border-fg-border rounded-lg text-fg-text placeholder-fg-text-secondary focus:outline-none focus:border-fg-gold/50"
              />
              {searchKeyword && (
                <button
                  onClick={() => setSearchKeyword('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-text-secondary hover:text-fg-text"
                >
                  ✕
                </button>
              )}
            </div>
            
            {/* 只看定制按钮 */}
            <button 
              onClick={() => setFilterCustom(!filterCustom)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-all ${
                filterCustom 
                  ? 'bg-fg-gold text-fg-bg font-medium' 
                  : 'bg-fg-card border border-fg-border text-fg-text-secondary hover:border-fg-gold/50 hover:text-fg-gold'
              }`}
            >
              ✨ 只看定制
            </button>
          </div>

          {/* 发布按钮 */}
          <button
            data-action="open-form"
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 bg-fg-gold text-fg-bg font-medium rounded-lg hover:bg-fg-gold/90 transition-colors flex items-center gap-2"
          >
            {showForm ? '收起' : '✏️ 写留言'}
          </button>
        </div>

        {/* 发布表单 */}
        {showForm && (
          <div className="card-base p-6 mb-8 border border-fg-gold/30">
            <div className="space-y-4">
              {/* 昵称 */}
              <div>
                <label className="block text-sm text-fg-text-secondary mb-1">昵称（选填）</label>
                <input
                  type="text"
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="匿名友友"
                  maxLength={20}
                  className="w-full sm:w-64 px-3 py-2 bg-fg-bg border border-fg-border rounded-lg text-fg-text placeholder-fg-text-secondary focus:outline-none focus:border-fg-gold/50"
                />
              </div>

              {/* 内容 */}
              <div>
                <label className="block text-sm text-fg-text-secondary mb-1">
                  留言内容 <span className="text-fg-gold">*</span>
                </label>
                <textarea
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="说点什么吧..."
                  maxLength={500}
                  rows={4}
                  className="w-full px-3 py-2 bg-fg-bg border border-fg-border rounded-lg text-fg-text placeholder-fg-text-secondary focus:outline-none focus:border-fg-gold/50 resize-none"
                />
                <div className="text-right text-xs text-fg-text-secondary mt-1">
                  {newContent.length}/500
                </div>
              </div>

              {/* 图片上传 */}
              <div>
                <label className="block text-sm text-fg-text-secondary mb-1">
                  图片（最多3张）
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleImageUpload(e.target.files)}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  {newImages.map((img, idx) => (
                    <div key={idx} className="relative group">
                      <img
                        src={img}
                        alt=""
                        className="w-20 h-20 object-cover rounded-lg border border-fg-border"
                      />
                      <button
                        onClick={() => setNewImages(prev => prev.filter((_, i) => i !== idx))}
                        className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  {newImages.length < 3 && (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="w-20 h-20 border-2 border-dashed border-fg-border rounded-lg flex items-center justify-center text-fg-text-secondary hover:border-fg-gold/50 hover:text-fg-gold transition-colors"
                    >
                      <span className="text-2xl">+</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 个性化定制 */}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  data-action="toggle-custom"
                  checked={isCustomRequest}
                  onChange={(e) => setIsCustomRequest(e.target.checked)}
                  className="w-4 h-4 accent-fg-gold"
                />
                <span className="text-fg-text">🎨 我想要个性化定制壁纸</span>
              </label>

              {/* 提交按钮 */}
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-fg-text-secondary hover:text-fg-text transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting || !newContent.trim()}
                  className="px-6 py-2 bg-fg-gold text-fg-bg font-medium rounded-lg hover:bg-fg-gold/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? '发布中...' : '发布留言'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 留言列表 */}
        {isLoading ? (
          <div className="text-center py-12 text-fg-text-secondary">
            加载中...
          </div>
        ) : paginatedMessages.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-5xl mb-4">💭</div>
            <p className="text-fg-text-secondary">
              {searchKeyword ? '没有找到相关留言' : '还没有留言，来做第一个留言的友友吧~'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {paginatedMessages.map((message) => (
              <div
                key={message.id}
                className={`card-base p-4 ${message.isCustomRequest ? 'border-l-2 border-fg-gold' : ''}`}
              >
                {/* 留言主体 */}
                <div className="flex gap-3">
                  {/* 头像 */}
                  <div className="text-3xl flex-shrink-0">{message.avatar}</div>
                  
                  {/* 内容区 */}
                  <div className="flex-1 min-w-0">
                    {/* 头部信息 */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-fg-text">{message.author}</span>
                      <span className="text-fg-text-secondary text-sm">{formatTime(message.createdAt)}</span>
                      {message.isCustomRequest && (
                        <span className="bg-fg-gold text-fg-bg px-2 py-0.5 rounded text-xs font-medium">
                          ✨ 定制需求
                        </span>
                      )}
                    </div>

                    {/* 文字内容 */}
                    <p className="mt-2 text-fg-text whitespace-pre-wrap break-words">{message.content}</p>

                    {/* 图片 */}
                    {message.images.length > 0 && (
                      <div className="mt-3">
                        {message.isCustomRequest && (
                          <div className="text-xs text-fg-gold mb-2">📎 参考图：</div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {message.images.map((img, idx) => (
                            <img
                              key={idx}
                              src={img}
                              alt=""
                              onClick={() => setPreviewImage(img)}
                              className={`object-cover rounded-lg cursor-pointer hover:opacity-90 transition-opacity ${
                                message.isCustomRequest 
                                  ? 'w-24 h-24 border-2 border-fg-gold' 
                                  : 'w-24 h-24 border border-fg-border'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 追评 */}
                    {message.appendContent && (
                      <div className="mt-3 pl-3 border-l-2 border-fg-gold/30">
                        <div className="text-xs text-fg-text-secondary mb-1">
                          追评 · {formatTime(message.appendAt!)}
                        </div>
                        <p className="text-fg-text">{message.appendContent}</p>
                      </div>
                    )}

                    {/* 操作栏 */}
                    <div className="mt-3 flex items-center gap-4 text-sm">
                      {/* 点赞 */}
                      <button
                        onClick={() => handleToggleLike(message.id)}
                        className={`flex items-center gap-1 transition-colors ${
                          message.likedByMe ? 'text-fg-gold' : 'text-fg-text-secondary hover:text-fg-gold'
                        }`}
                      >
                        {message.likedByMe ? '❤️' : '🤍'} {message.likes}
                      </button>

                      {/* 回复 */}
                      <button
                        onClick={() => {
                          setReplyingTo(replyingTo === message.id ? null : message.id)
                          setAppendingTo(null)
                        }}
                        className="text-fg-text-secondary hover:text-fg-text transition-colors"
                      >
                        💬 回复 {message.replies.length > 0 && `(${message.replies.length})`}
                      </button>

                      {/* 追评（仅对所有访客开放） */}
                      {!message.appendContent && (
                        <button
                          onClick={() => {
                            setAppendingTo(appendingTo === message.id ? null : message.id)
                            setReplyingTo(null)
                          }}
                          className="text-fg-text-secondary hover:text-fg-text transition-colors"
                        >
                          ✏️ 追评
                        </button>
                      )}
                    </div>

                    {/* 回复表单 */}
                    {replyingTo === message.id && (
                      <div className="mt-4 pl-3 border-l-2 border-fg-border space-y-3">
                        <textarea
                          value={replyContent}
                          onChange={(e) => setReplyContent(e.target.value)}
                          placeholder="写下你的回复..."
                          maxLength={300}
                          rows={2}
                          className="w-full px-3 py-2 bg-fg-bg border border-fg-border rounded-lg text-fg-text placeholder-fg-text-secondary focus:outline-none focus:border-fg-gold/50 resize-none text-sm"
                        />
                        
                        {/* 回复图片 */}
                        <input
                          ref={replyFileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleImageUpload(e.target.files, true)}
                          className="hidden"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => replyFileInputRef.current?.click()}
                            className="text-sm text-fg-text-secondary hover:text-fg-gold flex items-center gap-1"
                          >
                            📷 {replyImages.length > 0 ? `${replyImages.length}/1` : '添加图片'}
                          </button>
                          {replyImages.map((img, idx) => (
                            <div key={idx} className="relative">
                              <img src={img} alt="" className="w-10 h-10 object-cover rounded" />
                              <button
                                onClick={() => setReplyImages(prev => prev.filter((_, i) => i !== idx))}
                                className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white rounded-full text-xs"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                        
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => {
                              setReplyingTo(null)
                              setReplyContent('')
                              setReplyImages([])
                            }}
                            className="px-3 py-1 text-sm text-fg-text-secondary hover:text-fg-text"
                          >
                            取消
                          </button>
                          <button
                            onClick={() => handleSubmitReply(message.id)}
                            disabled={!replyContent.trim()}
                            className="px-3 py-1 text-sm bg-fg-gold text-fg-bg rounded hover:bg-fg-gold/90 disabled:opacity-50"
                          >
                            发布回复
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 追评表单 */}
                    {appendingTo === message.id && (
                      <div className="mt-4 pl-3 border-l-2 border-fg-gold/30 space-y-3">
                        <div className="text-sm text-fg-gold">✏️ 追加内容</div>
                        <textarea
                          value={appendContent}
                          onChange={(e) => setAppendContent(e.target.value)}
                          placeholder="写下你想补充的内容..."
                          maxLength={200}
                          rows={2}
                          className="w-full px-3 py-2 bg-fg-bg border border-fg-border rounded-lg text-fg-text placeholder-fg-text-secondary focus:outline-none focus:border-fg-gold/50 resize-none text-sm"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => {
                              setAppendingTo(null)
                              setAppendContent('')
                            }}
                            className="px-3 py-1 text-sm text-fg-text-secondary hover:text-fg-text"
                          >
                            取消
                          </button>
                          <button
                            onClick={() => handleSubmitAppend(message.id)}
                            disabled={!appendContent.trim()}
                            className="px-3 py-1 text-sm bg-fg-gold text-fg-bg rounded hover:bg-fg-gold/90 disabled:opacity-50"
                          >
                            发布追评
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 回复列表 */}
                    {message.replies.length > 0 && (
                      <div className="mt-4 pl-3 border-l-2 border-fg-border space-y-3">
                        {message.replies.map((reply) => (
                          <div key={reply.id} className="flex gap-2">
                            <div className="text-2xl flex-shrink-0">{reply.avatar}</div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-fg-text text-sm">{reply.author}</span>
                                <span className="text-fg-text-secondary text-xs">{formatTime(reply.createdAt)}</span>
                              </div>
                              <p className="mt-1 text-fg-text text-sm whitespace-pre-wrap">{reply.content}</p>
                              {reply.images.length > 0 && (
                                <img
                                  src={reply.images[0]}
                                  alt=""
                                  onClick={() => setPreviewImage(reply.images[0])}
                                  className="mt-2 w-20 h-20 object-cover rounded border border-fg-border cursor-pointer hover:border-fg-gold/50"
                                />
                              )}
                              <button
                                onClick={() => handleToggleReplyLike(message.id, reply.id)}
                                className={`mt-2 text-xs flex items-center gap-1 transition-colors ${
                                  reply.likedByMe ? 'text-fg-gold' : 'text-fg-text-secondary hover:text-fg-gold'
                                }`}
                              >
                                {reply.likedByMe ? '❤️' : '🤍'} {reply.likes}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {/* 分页 */}
            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-2 mt-8">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 bg-fg-card border border-fg-border rounded hover:border-fg-gold/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  ← 上一页
                </button>
                
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let page: number
                    if (totalPages <= 5) {
                      page = i + 1
                    } else if (currentPage <= 3) {
                      page = i + 1
                    } else if (currentPage >= totalPages - 2) {
                      page = totalPages - 4 + i
                    } else {
                      page = currentPage - 2 + i
                    }
                    return (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        className={`w-8 h-8 rounded transition-colors ${
                          currentPage === page
                            ? 'bg-fg-gold text-fg-bg'
                            : 'bg-fg-card border border-fg-border hover:border-fg-gold/50'
                        }`}
                      >
                        {page}
                      </button>
                    )
                  })}
                </div>
                
                <button
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1 bg-fg-card border border-fg-border rounded hover:border-fg-gold/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  下一页 →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 图片预览弹窗 */}
      {previewImage && (
        <div
          className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setPreviewImage(null)}
        >
          <img
            src={previewImage}
            alt=""
            className="max-w-full max-h-full object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            onClick={() => setPreviewImage(null)}
            className="absolute top-4 right-4 text-white text-3xl hover:text-fg-gold transition-colors"
          >
            ✕
          </button>
        </div>
      )}
    </section>
  )
}
