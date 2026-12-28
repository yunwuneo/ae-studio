import React, { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { CLIENT_INPUT } from './clientConstants'

interface ChipEditorProps {
  values: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  suggestions?: string[]
  tone?: 'neutral' | 'accent' | 'amber'
}

export const ClientChipEditor: React.FC<ChipEditorProps> = ({
  values,
  onChange,
  placeholder = '输入后按回车添加…',
  suggestions = [],
  tone = 'neutral'
}) => {
  const [input, setInput] = useState('')

  const addItems = (raw: string): void => {
    const tokens = raw
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (tokens.length === 0) return
    const next = [...values]
    for (const token of tokens) {
      if (!next.includes(token)) next.push(token)
    }
    onChange(next)
    setInput('')
  }

  const remove = (idx: number): void => {
    onChange(values.filter((_, i) => i !== idx))
  }

  const unusedSuggestions = suggestions.filter((s) => !values.includes(s))

  const pillClass =
    tone === 'accent'
      ? 'border-[#225d4e]/25 bg-[#225d4e]/[0.08] text-[#225d4e] dark:border-emerald-400/25 dark:bg-emerald-500/12 dark:text-emerald-300'
      : tone === 'amber'
        ? 'border-amber-500/30 bg-amber-500/[0.08] text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-300'
        : 'border-black/[0.09] bg-black/[0.035] text-zinc-700 dark:border-white/[0.11] dark:bg-white/[0.06] dark:text-zinc-200'

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {values.map((val, idx) => (
          <span
            key={`${val}-${idx}`}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[12px] ${pillClass}`}
          >
            <span>{val}</span>
            <button
              type="button"
              onClick={() => remove(idx)}
              aria-label={`移除 ${val}`}
              className="opacity-60 hover:opacity-100 transition-opacity"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        <div className="inline-flex items-center gap-1 min-w-[140px] flex-1">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter' || e.key === ',' || e.key === '，') {
                e.preventDefault()
                addItems(input)
              } else if (e.key === 'Backspace' && !input && values.length > 0) {
                remove(values.length - 1)
              }
            }}
            onBlur={() => {
              if (input.trim()) addItems(input)
            }}
            placeholder={placeholder}
            className={`${CLIENT_INPUT} h-7 py-0 px-2.5 text-[12px] flex-1 min-w-[120px]`}
          />
          {input.trim() && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                addItems(input)
              }}
              aria-label="添加标签"
              className="h-7 px-2 rounded-md border border-black/[0.1] dark:border-white/[0.12] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {unusedSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          <span className="text-zinc-400 mr-0.5">常用：</span>
          {unusedSuggestions.slice(0, 6).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange([...values, s])}
              className="px-1.5 py-0.5 rounded border border-dashed border-black/[0.1] dark:border-white/[0.12] text-zinc-500 dark:text-zinc-400 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

interface BulletListEditorProps {
  values: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  addLabel?: string
  accent?: 'neutral' | 'emerald' | 'amber'
}

export const ClientBulletListEditor: React.FC<BulletListEditorProps> = ({
  values,
  onChange,
  placeholder = '输入一条内容后按回车…',
  addLabel = '添加',
  accent = 'neutral'
}) => {
  const [draftLine, setDraftLine] = useState('')

  const dotColor =
    accent === 'emerald'
      ? 'bg-[#225d4e] dark:bg-emerald-400'
      : accent === 'amber'
        ? 'bg-amber-500'
        : 'bg-zinc-400 dark:bg-zinc-500'

  const handleAdd = (): void => {
    const trimmed = draftLine.trim()
    if (!trimmed) return
    onChange([...values, trimmed])
    setDraftLine('')
  }

  return (
    <div className="space-y-1.5">
      {values.length > 0 && (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] border-t border-black/[0.06] dark:border-white/[0.07]">
          {values.map((item, idx) => (
            <div key={idx} className="group py-1.5 flex items-start gap-2">
              <span className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${dotColor}`} />
              <input
                value={item}
                onChange={(e) => {
                  const next = [...values]
                  next[idx] = e.target.value
                  onChange(next)
                }}
                className="flex-1 bg-transparent text-[12.5px] text-zinc-800 dark:text-zinc-200 outline-none py-0.5 leading-relaxed focus:text-zinc-950 dark:focus:text-white"
              />
              <button
                type="button"
                onClick={() => onChange(values.filter((_, i) => i !== idx))}
                aria-label="删除此条"
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-zinc-400 hover:text-rose-500 transition-opacity shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5 pt-0.5">
        <input
          value={draftLine}
          onChange={(e) => setDraftLine(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              handleAdd()
            }
          }}
          placeholder={placeholder}
          className={`${CLIENT_INPUT} flex-1 h-8 py-0`}
        />
        <button
          type="button"
          disabled={!draftLine.trim()}
          onClick={handleAdd}
          className="h-8 px-2.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] disabled:opacity-35 inline-flex items-center gap-1 transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {addLabel}
        </button>
      </div>
    </div>
  )
}
