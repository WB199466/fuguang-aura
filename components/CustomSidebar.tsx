'use client'

import { useState } from 'react'

export default function CustomSidebar() {
  const [isOpen, setIsOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [submitted, setSubmitted] = useState(false)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file && file.type.startsWith('image/')) {
      setSelectedFile(file)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (message.trim() || selectedFile) {
      // 模拟提交
      setSubmitted(true)
      setTimeout(() => {
        setIsOpen(false)
        setMessage('')
        setSelectedFile(null)
        setSubmitted(false)
      }, 2000)
    }
  }

  return (
    <>
      {/* 悬浮按钮 */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed right-6 bottom-24 z-50 w-14 h-14 rounded-full bg-gradient-to-br from-fg-gold to-yellow-500 flex items-center justify-center shadow-lg hover:shadow-xl hover:shadow-fg-gold/30 transition-all duration-300 hover:scale-110 active:scale-95 group"
        aria-label="个性化定制"
      >
        <svg 
          className="w-6 h-6 text-fg-bg transition-transform duration-300 group-hover:rotate-12" 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
        </svg>
        {/* 脉冲光环 */}
        <span className="absolute inset-0 rounded-full bg-fg-gold/30 animate-ping" />
      </button>

      {/* 侧边栏面板 */}
      <div
        className={`fixed right-0 top-0 h-full w-80 bg-fg-card/95 backdrop-blur-md border-l border-fg-border z-50 transform transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="h-full flex flex-col">
          {/* 面板头部 */}
          <div className="flex items-center justify-between p-4 border-b border-fg-border">
            <h2 className="text-lg font-bold text-fg-text flex items-center">
              <span className="mr-2">🎨</span>
              个性化定制
            </h2>
            <button
              onClick={() => setIsOpen(false)}
              className="p-2 text-fg-text-secondary hover:text-fg-gold transition-colors rounded-lg hover:bg-fg-card-hover"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* 面板内容 */}
          <div className="flex-1 p-4 overflow-y-auto">
            {submitted ? (
              <div className="flex flex-col items-center justify-center h-full text-center animate-fade-in">
                <div className="text-6xl mb-4">🎉</div>
                <h3 className="text-xl font-bold text-fg-gold mb-2">收到！</h3>
                <p className="text-fg-text-secondary">我们会尽快联系你</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <p className="text-fg-text-secondary text-sm leading-relaxed">
                  想要专属壁纸？告诉我们你的想法
                </p>

                {/* 留言输入框 */}
                <div>
                  <label className="block text-fg-text text-sm font-medium mb-2">
                    你的想法
                  </label>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="描述你想要的壁纸风格、元素、色调..."
                    rows={4}
                    className="w-full px-4 py-3 bg-fg-bg border border-fg-border rounded-lg text-fg-text placeholder-fg-text-secondary/50 resize-none focus:outline-none focus:border-fg-gold transition-colors"
                  />
                </div>

                {/* 图片上传区域 */}
                <div>
                  <label className="block text-fg-text text-sm font-medium mb-2">
                    参考图片（可选）
                  </label>
                  <div
                    onDrop={handleDrop}
                    onDragOver={(e) => e.preventDefault()}
                    className="relative border-2 border-dashed border-fg-border rounded-lg p-6 text-center hover:border-fg-gold/50 transition-colors cursor-pointer"
                  >
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    {selectedFile ? (
                      <div className="flex flex-col items-center">
                        <img
                          src={URL.createObjectURL(selectedFile)}
                          alt="预览"
                          className="w-20 h-20 object-cover rounded-lg mb-2"
                        />
                        <p className="text-xs text-fg-text-secondary truncate max-w-full">
                          {selectedFile.name}
                        </p>
                      </div>
                    ) : (
                      <>
                        <svg className="w-10 h-10 mx-auto text-fg-text-secondary mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <p className="text-sm text-fg-text-secondary">
                          点击上传或拖拽图片
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {/* 提交按钮 */}
                <button
                  type="submit"
                  className="w-full py-3 bg-gradient-to-r from-fg-gold to-yellow-500 text-fg-bg font-semibold rounded-lg transition-all duration-200 hover:shadow-lg hover:shadow-fg-gold/30 active:scale-95"
                >
                  提交定制需求
                </button>

                <p className="text-xs text-fg-text-secondary/50 text-center">
                  我们会尽快回复你的邮箱
                </p>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* 遮罩层 */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}
    </>
  )
}
