import React, { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { useBecameTrue } from './motion'

export type SaveDotStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

export interface SaveStateDotProps {
  status: SaveDotStatus
  savedAt?: string
  onRetry?: () => void
  className?: string
}

/**
 * Compact 6–12px save indicator designed to stay visible at every viewport width.
 * Replaces text labels that collapse on narrower laptops.
 */
export const SaveStateDot: React.FC<SaveStateDotProps> = ({
  status,
  savedAt,
  onRetry,
  className = ''
}) => {
  const becameSaved = useBecameTrue(status === 'saved')
  const [showCheck, setShowCheck] = useState(false)

  useEffect(() => {
    if (!becameSaved) {
      setShowCheck(false)
      return
    }
    setShowCheck(true)
    const timer = window.setTimeout(() => {
      setShowCheck(false)
    }, 1600)
    return () => {
      window.clearTimeout(timer)
    }
  }, [becameSaved])

  if (status === 'idle' && !savedAt) {
    return null
  }

  const savedTooltip = savedAt ? `已保存 · ${savedAt}` : '已保存'

  if (status === 'error') {
    if (onRetry) {
      return (
        <button
          type="button"
          onClick={onRetry}
          title="保存失败，点击重试"
          aria-label="保存失败，点击重试"
          className={`ae-press inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full hover:bg-rose-500/12 ${className}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />
        </button>
      )
    }
    return (
      <span
        role="status"
        aria-live="polite"
        title="保存失败"
        aria-label="保存失败"
        className={`inline-flex h-3 w-3 shrink-0 items-center justify-center ${className}`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />
      </span>
    )
  }

  if (status === 'saving') {
    return (
      <span
        role="status"
        aria-live="polite"
        title="保存中…"
        aria-label="保存中"
        className={`inline-flex h-3 w-3 shrink-0 items-center justify-center ${className}`}
      >
        <span className="ae-breathe h-1.5 w-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400" />
      </span>
    )
  }

  if (status === 'dirty') {
    return (
      <span
        role="status"
        aria-live="polite"
        title="未保存"
        aria-label="未保存"
        className={`inline-flex h-3 w-3 shrink-0 items-center justify-center ${className}`}
      >
        <span className="h-1.5 w-1.5 rounded-full border-[1.5px] border-zinc-400 dark:border-zinc-500" />
      </span>
    )
  }

  if (status === 'saved') {
    return (
      <span
        role="status"
        aria-live="polite"
        title={savedTooltip}
        aria-label={savedTooltip}
        className={`relative inline-flex h-3 w-3 shrink-0 items-center justify-center ${className}`}
      >
        <span
          className={`absolute flex items-center justify-center transition-opacity duration-300 ${
            showCheck ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <Check
            className={`h-3 w-3 text-[#225d4e] dark:text-emerald-400 ${
              showCheck ? 'ae-check-pop' : ''
            }`}
            strokeWidth={2.25}
          />
        </span>
        <span
          className={`h-1.5 w-1.5 rounded-full bg-zinc-400/45 dark:bg-zinc-500/50 transition-opacity duration-300 ${
            showCheck ? 'opacity-0' : 'opacity-100'
          }`}
        />
      </span>
    )
  }

  // idle with savedAt
  return (
    <span
      role="status"
      aria-live="polite"
      title={savedTooltip}
      aria-label={savedTooltip}
      className={`inline-flex h-3 w-3 shrink-0 items-center justify-center ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-zinc-400/40 dark:bg-zinc-500/45" />
    </span>
  )
}
