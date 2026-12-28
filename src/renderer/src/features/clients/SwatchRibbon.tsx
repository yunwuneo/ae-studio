import React, { useEffect, useRef, useState } from 'react'
import { Check, Copy, Plus, Trash2 } from 'lucide-react'
import type { BrandColorSwatch } from '@shared/types'
import { AnchoredPopover } from '../library/RelationPillPicker'
import { CLIENT_BTN_GHOST, CLIENT_BTN_PRIMARY, CLIENT_INPUT } from './clientConstants'

interface Props {
  swatches: BrandColorSwatch[]
  onChange: (next: BrandColorSwatch[]) => void
  onCopyHex?: (hex: string) => void
}

function normalizeHex(raw: string): string {
  const cleaned = raw.trim().replace(/^#/, '').toUpperCase()
  if (/^[0-9A-F]{3}$/.test(cleaned)) {
    return `#${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`
  }
  if (/^[0-9A-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`
  }
  return ''
}

function srgbChannel(c: number): number {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

function getRelativeLuminance(hex: string): number {
  const norm = normalizeHex(hex) || '#225D4E'
  const r = parseInt(norm.slice(1, 3), 16)
  const g = parseInt(norm.slice(3, 5), 16)
  const b = parseInt(norm.slice(5, 7), 16)
  return 0.2126 * srgbChannel(r) + 0.7152 * srgbChannel(g) + 0.0722 * srgbChannel(b)
}

function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

function getBestInk(hex: string): { color: string; ratio: number; isLight: boolean; passesAA: boolean } {
  const lum = getRelativeLuminance(hex)
  const vsWhite = contrastRatio(1.0, lum)
  const vsBlack = contrastRatio(lum, 0.0)
  const isLight = vsWhite >= vsBlack
  const ratio = isLight ? vsWhite : vsBlack
  return {
    color: isLight ? '#FFFFFF' : '#111214',
    ratio,
    isLight,
    passesAA: ratio >= 4.5
  }
}

export const SwatchRibbon: React.FC<Props> = ({ swatches, onChange, onCopyHex }) => {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [addingOpen, setAddingOpen] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const addBtnRef = useRef<HTMLButtonElement>(null)
  const swatchRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const handleCopy = (sw: BrandColorSwatch): void => {
    const hex = normalizeHex(sw.hex) || sw.hex.toUpperCase()
    void navigator.clipboard?.writeText(hex).catch(() => {})
    setCopiedId(sw.id)
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId((cur) => (cur === sw.id ? null : cur))
    }, 1200)
    onCopyHex?.(hex)
  }

  const editingSwatch = editingId ? swatches.find((s) => s.id === editingId) || null : null
  const editingTriggerRef = useRef<HTMLButtonElement | null>(null)
  if (editingId) {
    editingTriggerRef.current = swatchRefs.current[editingId] ?? null
  }

  return (
    <div className="space-y-2">
      <div className="flex items-stretch w-full overflow-x-auto pb-1 pt-1">
        <div className="inline-flex items-stretch min-w-0 flex-1 max-w-full">
          {swatches.map((sw, idx) => {
            const validHex = normalizeHex(sw.hex) || '#225D4E'
            const ink = getBestInk(validHex)
            const isFirst = idx === 0
            const isCopied = copiedId === sw.id
            const contrastText = `对比度 ${ink.ratio.toFixed(1)}:1（${
              ink.isLight ? '白字' : '黑字'
            }${ink.passesAA ? ' · 符合 WCAG AA' : ' · 低于 4.5:1'}）`

            return (
              <div
                key={sw.id}
                className="flex flex-col min-w-[96px] flex-1 max-w-[168px] group/sw"
              >
                <button
                  ref={(el) => {
                    swatchRefs.current[sw.id] = el
                  }}
                  type="button"
                  onClick={() => setEditingId((cur) => (cur === sw.id ? null : sw.id))}
                  title={`${sw.name}${sw.usage ? ` · ${sw.usage}` : ''} · ${contrastText}（点击编辑）`}
                  style={{
                    backgroundColor: validHex,
                    transition: 'transform var(--dur-touch) var(--ease-out-expo)'
                  }}
                  className={`relative h-[56px] w-full flex items-end justify-between p-2 outline-none hover:-translate-y-0.5 focus-visible:z-10 ${
                    isFirst ? 'rounded-l-lg' : ''
                  } border-r border-white/20 dark:border-black/30`}
                >
                  <span
                    title={contrastText}
                    style={{ color: ink.color }}
                    className={`text-[12px] font-semibold leading-none tracking-tight select-none ${
                      ink.passesAA ? 'opacity-90' : 'opacity-65'
                    }`}
                  >
                    Aa
                  </span>
                  {sw.usage && (
                    <span
                      style={{ color: ink.color }}
                      className="text-[10px] leading-none opacity-0 group-hover/sw:opacity-80 transition-opacity truncate max-w-[68px]"
                    >
                      {sw.usage}
                    </span>
                  )}
                </button>

                <div className="pt-1.5 pr-2 min-w-0">
                  <div className="text-[12px] font-medium text-zinc-800 dark:text-zinc-200 truncate">
                    {sw.name}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(sw)}
                    title="点击复制 HEX"
                    className="ae-press mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-2.5 h-2.5 text-[#225d4e] dark:text-emerald-400 ae-check-pop" />
                        <span className="text-[#225d4e] dark:text-emerald-400 font-sans">已复制</span>
                      </>
                    ) : (
                      <>
                        <span>{validHex}</span>
                        <Copy className="w-2.5 h-2.5 opacity-0 group-hover/sw:opacity-70 transition-opacity" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )
          })}

          {/* Trailing dashed + block */}
          <div className="flex flex-col shrink-0">
            <button
              ref={addBtnRef}
              type="button"
              onClick={() => {
                setEditingId(null)
                setAddingOpen((v) => !v)
              }}
              title="添加品牌色板"
              aria-label="添加品牌色板"
              className={`ae-press h-[56px] w-[56px] flex items-center justify-center border border-dashed border-black/[0.14] dark:border-white/[0.16] text-zinc-500 dark:text-zinc-400 hover:border-[#225d4e]/60 hover:text-[#225d4e] dark:hover:border-emerald-400/50 dark:hover:text-emerald-300 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] ${
                swatches.length === 0 ? 'rounded-lg' : 'rounded-r-lg border-l-0'
              }`}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Add Swatch Popover */}
      {addingOpen && (
        <AnchoredPopover
          trigger={addBtnRef}
          width={268}
          className="p-3"
          onClose={() => setAddingOpen(false)}
        >
          <SwatchForm
            submitLabel="添加色板"
            onCancel={() => setAddingOpen(false)}
            onSubmit={(data) => {
              const next: BrandColorSwatch = {
                id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                name: data.name || data.hex,
                hex: data.hex,
                usage: data.usage
              }
              onChange([...swatches, next])
              setAddingOpen(false)
            }}
          />
        </AnchoredPopover>
      )}

      {/* Edit Swatch Popover */}
      {editingSwatch && (
        <AnchoredPopover
          key={editingSwatch.id}
          trigger={editingTriggerRef}
          width={268}
          className="p-3"
          onClose={() => setEditingId(null)}
        >
          <SwatchForm
            initial={editingSwatch}
            submitLabel="保存"
            onCancel={() => setEditingId(null)}
            onDelete={() => {
              onChange(swatches.filter((c) => c.id !== editingSwatch.id))
              setEditingId(null)
            }}
            onSubmit={(data) => {
              onChange(
                swatches.map((c) =>
                  c.id === editingSwatch.id
                    ? { ...c, name: data.name || data.hex, hex: data.hex, usage: data.usage }
                    : c
                )
              )
              setEditingId(null)
            }}
          />
        </AnchoredPopover>
      )}
    </div>
  )
}

interface SwatchFormProps {
  initial?: BrandColorSwatch
  submitLabel: string
  onCancel: () => void
  onDelete?: () => void
  onSubmit: (data: { name: string; hex: string; usage: string }) => void
}

const SwatchForm: React.FC<SwatchFormProps> = ({
  initial,
  submitLabel,
  onCancel,
  onDelete,
  onSubmit
}) => {
  const [hex, setHex] = useState(initial?.hex || '#225D4E')
  const [name, setName] = useState(initial?.name || '')
  const [usage, setUsage] = useState(initial?.usage || '')
  const validHex = normalizeHex(hex) || '#225D4E'
  const ink = getBestInk(validHex)

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    onSubmit({
      hex: validHex,
      name: name.trim(),
      usage: usage.trim()
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5">
      <div className="flex items-center gap-2">
        <label className="relative w-8 h-8 rounded-md border border-black/[0.14] dark:border-white/[0.16] shrink-0 cursor-pointer overflow-hidden">
          <span className="block w-full h-full" style={{ backgroundColor: validHex }} />
          <input
            type="color"
            value={validHex}
            onChange={(e) => setHex(e.target.value.toUpperCase())}
            className="sr-only"
          />
        </label>
        <input
          value={hex}
          onChange={(e) => setHex(e.target.value.toUpperCase())}
          placeholder="#225D4E"
          className={`${CLIENT_INPUT} h-8 py-0 flex-1 font-mono tabular-nums text-[12px]`}
        />
      </div>

      <input
        data-autofocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="色名（如：松木绿）"
        className={`${CLIENT_INPUT} h-8 py-0 w-full text-[12px]`}
      />

      <input
        value={usage}
        onChange={(e) => setUsage(e.target.value)}
        placeholder="用途（如：主色 / 辅色 / 点缀）"
        className={`${CLIENT_INPUT} h-8 py-0 w-full text-[12px]`}
      />

      <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums pt-0.5">
        <span>{ink.isLight ? '浅字' : '深字'}对比度 {ink.ratio.toFixed(1)}:1</span>
        <span className={ink.passesAA ? 'text-[#225d4e] dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
          {ink.passesAA ? 'AA 易读' : '慎用小字'}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="ae-press p-1.5 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/[0.08]"
            aria-label="删除色板"
            title="删除色板"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onCancel} className={`${CLIENT_BTN_GHOST} h-7 py-0 px-2`}>
            取消
          </button>
          <button type="submit" className={`${CLIENT_BTN_PRIMARY} h-7 py-0 px-2.5`}>
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  )
}
