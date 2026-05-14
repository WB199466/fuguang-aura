'use client'

import { useState } from 'react'

interface PromptBlockProps {
  positive: string
  negative: string
  model: string
  params: string
}

export default function PromptBlock({ positive, negative, model, params }: PromptBlockProps) {
  const [copied, setCopied] = useState<string | null>(null)

  const copyToClipboard = async (text: string, type: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(type)
      setTimeout(() => setCopied(null), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  const fullPrompt = `${positive} ${params}`

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-fg-text flex items-center">
        <svg className="w-5 h-5 mr-2 text-fg-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
        </svg>
        Prompt 信息
      </h3>

      {/* Positive Prompt */}
      <div className="bg-fg-card border border-fg-border rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 bg-fg-card-hover border-b border-fg-border">
          <span className="text-sm text-fg-text-secondary">正向提示词</span>
          <button
            onClick={() => copyToClipboard(positive, 'positive')}
            className="flex items-center space-x-1 text-sm text-fg-gold hover:text-fg-text transition-colors btn-hover px-2 py-1 rounded-lg hover:bg-fg-card"
          >
            {copied === 'positive' ? (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>已复制</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                <span>复制</span>
              </>
            )}
          </button>
        </div>
        <pre className="p-4 text-sm text-fg-text-secondary whitespace-pre-wrap font-mono leading-relaxed overflow-x-auto">
          {positive}
        </pre>
      </div>

      {/* Negative Prompt */}
      <div className="bg-fg-card border border-fg-border rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 bg-fg-card-hover border-b border-fg-border">
          <span className="text-sm text-fg-text-secondary">负向提示词</span>
          <button
            onClick={() => copyToClipboard(negative, 'negative')}
            className="flex items-center space-x-1 text-sm text-fg-gold hover:text-fg-text transition-colors btn-hover px-2 py-1 rounded-lg hover:bg-fg-card"
          >
            {copied === 'negative' ? (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>已复制</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                <span>复制</span>
              </>
            )}
          </button>
        </div>
        <pre className="p-4 text-sm text-fg-text-secondary whitespace-pre-wrap font-mono leading-relaxed overflow-x-auto">
          {negative}
        </pre>
      </div>

      {/* Model & Params */}
      <div className="flex flex-wrap gap-4 text-sm">
        <div className="flex items-center space-x-2 px-3 py-1.5 bg-fg-card border border-fg-border rounded-lg">
          <span className="text-fg-text-secondary">模型:</span>
          <span className="text-fg-gold font-mono">{model}</span>
        </div>
        <button
          onClick={() => copyToClipboard(params, 'params')}
          className="flex items-center space-x-2 px-3 py-1.5 bg-fg-card border border-fg-border rounded-lg hover:border-fg-gold/50 transition-colors btn-hover"
        >
          <span className="text-fg-text-secondary">参数:</span>
          <span className="text-fg-gold font-mono">{params}</span>
          {copied === 'params' ? (
            <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          )}
        </button>
      </div>

      {/* Copy Full Prompt Button */}
      <button
        onClick={() => copyToClipboard(fullPrompt, 'full')}
        className="w-full py-3 bg-gradient-to-r from-fg-gold/20 to-yellow-500/20 border border-fg-gold/30 text-fg-gold font-medium rounded-lg hover:from-fg-gold/30 hover:to-yellow-500/30 transition-all btn-hover flex items-center justify-center gap-2"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
        {copied === 'full' ? '已复制完整Prompt!' : '复制完整Prompt'}
      </button>
    </div>
  )
}
