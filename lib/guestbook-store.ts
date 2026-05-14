// 留言数据存储 - localStorage 方案

export interface Reply {
  id: string
  content: string
  author: string
  avatar: string
  images: string[]
  createdAt: string
  likes: number
  likedByMe: boolean
}

export interface GuestMessage {
  id: string
  content: string
  images: string[]
  author: string
  avatar: string
  createdAt: string
  likes: number
  likedByMe: boolean
  replies: Reply[]
  isCustomRequest: boolean
  // 追评
  appendContent?: string
  appendAt?: string
}

const STORAGE_KEY = 'fuguang-guestbook'

// 随机头像 emoji 列表
export const avatarEmojis = ['🌸', '🍀', '🌙', '⭐', '🎨', '🎭', '🎪', '🎯', '🎲', '🦊', '🐱', '🐶', '🐲', '🦋', '🌺', '🍄']

// 生成随机头像
export function getRandomAvatar(): string {
  return avatarEmojis[Math.floor(Math.random() * avatarEmojis.length)]
}

// 生成唯一 ID
export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

// 格式化时间
export function formatTime(isoString: string): string {
  const date = new Date(isoString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)
  
  if (diffMins < 1) return '刚刚'
  if (diffMins < 60) return `${diffMins}分钟前`
  if (diffHours < 24) return `${diffHours}小时前`
  if (diffDays < 7) return `${diffDays}天前`
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

// 获取存储数据
function getMessages(): GuestMessage[] {
  if (typeof window === 'undefined') return []
  try {
    const data = localStorage.getItem(STORAGE_KEY)
    return data ? JSON.parse(data) : []
  } catch {
    return []
  }
}

// 保存存储数据
function saveMessages(messages: GuestMessage[]): boolean {
  if (typeof window === 'undefined') return false
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages))
    return true
  } catch {
    console.warn('localStorage 存储已满，无法保存留言')
    return false
  }
}

/**
 * 获取所有留言
 */
export function getAllMessages(): GuestMessage[] {
  return getMessages()
}

/**
 * 添加留言
 */
export function addMessage(message: Omit<GuestMessage, 'id' | 'createdAt' | 'likes' | 'likedByMe' | 'replies'>): GuestMessage | null {
  const messages = getMessages()
  const newMessage: GuestMessage = {
    ...message,
    id: generateId(),
    createdAt: new Date().toISOString(),
    likes: 0,
    likedByMe: false,
    replies: []
  }
  messages.unshift(newMessage) // 新留言放最前面
  if (saveMessages(messages)) {
    return newMessage
  }
  return null
}

/**
 * 点赞留言
 */
export function toggleLike(messageId: string): GuestMessage | null {
  const messages = getMessages()
  const message = messages.find(m => m.id === messageId)
  if (!message) return null
  
  message.likedByMe = !message.likedByMe
  message.likes = message.likedByMe ? message.likes + 1 : message.likes - 1
  saveMessages(messages)
  return message
}

/**
 * 添加回复
 */
export function addReply(messageId: string, reply: Omit<Reply, 'id' | 'createdAt' | 'likes' | 'likedByMe'>): Reply | null {
  const messages = getMessages()
  const message = messages.find(m => m.id === messageId)
  if (!message) return null
  
  const newReply: Reply = {
    ...reply,
    id: generateId(),
    createdAt: new Date().toISOString(),
    likes: 0,
    likedByMe: false
  }
  message.replies.push(newReply)
  saveMessages(messages)
  return newReply
}

/**
 * 点赞回复
 */
export function toggleReplyLike(messageId: string, replyId: string): GuestMessage | null {
  const messages = getMessages()
  const message = messages.find(m => m.id === messageId)
  if (!message) return null
  
  const reply = message.replies.find(r => r.id === replyId)
  if (!reply) return null
  
  reply.likedByMe = !reply.likedByMe
  reply.likes = reply.likedByMe ? reply.likes + 1 : reply.likes - 1
  saveMessages(messages)
  return message
}

/**
 * 追加内容（追评）
 */
export function appendContent(messageId: string, content: string): GuestMessage | null {
  const messages = getMessages()
  const message = messages.find(m => m.id === messageId)
  if (!message) return null
  
  message.appendContent = content
  message.appendAt = new Date().toISOString()
  saveMessages(messages)
  return message
}

/**
 * 删除留言
 */
export function deleteMessage(messageId: string): boolean {
  const messages = getMessages()
  const index = messages.findIndex(m => m.id === messageId)
  if (index === -1) return false
  
  messages.splice(index, 1)
  return saveMessages(messages)
}

/**
 * 搜索留言
 */
export function searchMessages(keyword: string): GuestMessage[] {
  const messages = getMessages()
  if (!keyword.trim()) return messages
  
  const lowerKeyword = keyword.toLowerCase()
  return messages.filter(m => 
    m.content.toLowerCase().includes(lowerKeyword) ||
    m.author.toLowerCase().includes(lowerKeyword)
  )
}

/**
 * 压缩图片为 base64
 * @param file 图片文件
 * @param maxWidth 最大宽度
 * @param quality JPEG 质量 0-1
 */
export function compressImage(file: File, maxWidth: number = 800, quality: number = 0.6): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        let { width, height } = img
        
        // 等比缩放
        if (width > maxWidth) {
          height = (height * maxWidth) / width
          width = maxWidth
        }
        
        canvas.width = width
        canvas.height = height
        
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('无法创建 canvas context'))
          return
        }
        
        ctx.drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', quality)
        resolve(dataUrl)
      }
      img.onerror = () => reject(new Error('图片加载失败'))
      img.src = e.target?.result as string
    }
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsDataURL(file)
  })
}

/**
 * 估算 localStorage 使用量（字节）
 */
export function estimateStorageUsage(): number {
  if (typeof window === 'undefined') return 0
  const data = localStorage.getItem(STORAGE_KEY) || ''
  return new Blob([data]).size
}
