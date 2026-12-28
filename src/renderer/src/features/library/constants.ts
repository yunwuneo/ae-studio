import { FileText, Globe2, Image, StickyNote } from 'lucide-react'
import type { LibraryCategory, LibraryItemKind } from '@shared/types'

export const CATEGORY_LABELS: Record<LibraryCategory, string> = {
  spatial: '空间造型',
  facade: '门头与坪效',
  interaction: '互动机制',
  lighting: '灯光材质',
  graphic: '平面延展',
  strategy: '策略洞察',
  other: '其他'
}

export const ASSET_KINDS = {
  web_link: { label: '网页', icon: Globe2, tone: 'bg-[#225d4e]/10 dark:bg-emerald-500/15 text-[#225d4e] dark:text-emerald-300' },
  image: { label: '图片', icon: Image, tone: 'bg-zinc-500/10 text-zinc-700 dark:text-zinc-300' },
  document: { label: '文档', icon: FileText, tone: 'bg-zinc-500/12 text-zinc-700 dark:text-zinc-300' },
  note: { label: '纯灵感', icon: StickyNote, tone: 'bg-amber-500/10 text-amber-800 dark:text-amber-300' }
} satisfies Record<LibraryItemKind, { label: string; icon: typeof Image; tone: string }>

const textFormat = 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-300'
const slidesFormat = 'bg-orange-500/10 text-orange-800 dark:text-orange-300'
const wordFormat = 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
const sheetFormat = 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'

const DOCUMENT_TONES: Record<string, string> = {
  pdf: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  pptx: slidesFormat, ppt: slidesFormat,
  docx: wordFormat, doc: wordFormat,
  xlsx: sheetFormat, xls: sheetFormat, csv: sheetFormat,
  md: textFormat, txt: textFormat
}

export const NOTE_COLORS = {
  amber: { label: '琥珀', dot: 'bg-amber-400', paper: 'bg-amber-50 text-amber-900 dark:bg-amber-950/35 dark:text-amber-200' },
  emerald: { label: '翠绿', dot: 'bg-emerald-400', paper: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200' },
  sky: { label: '天蓝', dot: 'bg-sky-400', paper: 'bg-sky-50 text-sky-900 dark:bg-sky-950/35 dark:text-sky-200' },
  zinc: { label: '锌灰', dot: 'bg-zinc-400', paper: 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200' }
}

export type NoteColor = keyof typeof NOTE_COLORS

export function noteColor(value?: string): NoteColor {
  return value && Object.hasOwn(NOTE_COLORS, value) ? value as NoteColor : 'amber'
}

export function documentFormat(ext = '') {
  const format = ext.replace(/^\./, '').toLowerCase()
  return { label: format.toUpperCase() || '文档', tone: DOCUMENT_TONES[format] ?? textFormat }
}

export { shortcut } from '../../components/ui/shortcut'

export function fileManagerLabel(platform: string): string {
  return platform === 'darwin' ? '在访达中显示' : '在资源管理器中显示'
}

export function formatAssetTime(value: string, timeOnly = false): string {
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    ...(timeOnly ? {} : { month: 'short', day: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).format(date)
}

export const SURFACE_BASE = 'border bg-white dark:bg-[#17181B]'
export const SURFACE_BORDER_DEFAULT = 'border-black/[0.08] dark:border-white/[0.09]'
export const SURFACE_BORDER_PENDING = 'border-dashed border-amber-600/50 dark:border-amber-400/40'
export const SURFACE = `${SURFACE_BASE} ${SURFACE_BORDER_DEFAULT}`
export const DIVIDER = 'border-black/[0.07] dark:border-white/[0.08]'
export const INPUT_BASE = 'min-w-0 rounded-lg border border-black/[0.1] bg-white outline-none focus:border-[#225d4e] dark:border-white/[0.12] dark:bg-[#1C1D22] dark:focus:border-emerald-500'
export const INPUT = `${INPUT_BASE} px-2.5 py-1.5 text-xs`
export const BUTTON_BASE = 'ae-press ae-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50'
export const BUTTON_IDLE = `${SURFACE_BORDER_DEFAULT} bg-white dark:bg-[#1C1D22] enabled:hover:border-[#225d4e]/50 dark:enabled:hover:border-emerald-400/50`
export const BUTTON_ACTIVE = 'border-[#225d4e]/35 bg-[#225d4e]/10 text-[#225d4e] dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300'
export const BUTTON_ACCENT_OUTLINE = 'border-[#225d4e]/40 bg-white text-[#225d4e] enabled:hover:border-[#225d4e]/70 enabled:hover:bg-[#225d4e]/[0.05] dark:border-emerald-400/35 dark:bg-[#1C1D22] dark:text-emerald-300 dark:enabled:hover:border-emerald-400/60 dark:enabled:hover:bg-emerald-500/10'
export const BUTTON = `${BUTTON_BASE} ${BUTTON_IDLE}`
export const BUTTON_DANGER = `${BUTTON_BASE} ${SURFACE_BORDER_DEFAULT} bg-white text-rose-700 enabled:hover:border-rose-500/50 enabled:hover:bg-rose-50 dark:bg-[#1C1D22] dark:text-rose-300 dark:enabled:hover:border-rose-400/50 dark:enabled:hover:bg-rose-500/10`
export const PRIMARY = 'ae-btn-primary inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50'
export const ICON_BUTTON_BASE = 'ae-press inline-flex shrink-0 items-center justify-center rounded-md disabled:opacity-40'
export const ICON_BUTTON_IDLE = 'text-zinc-500 hover:bg-black/[0.06] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.09] dark:hover:text-zinc-100'
export const ICON_BUTTON_DANGER = 'text-zinc-500 hover:bg-rose-500/10 hover:text-rose-700 dark:text-zinc-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300'
export const ICON_BUTTON = `${ICON_BUTTON_BASE} ${ICON_BUTTON_IDLE} p-1.5`
export const CHIP_BASE = 'inline-flex min-w-0 items-center gap-1 rounded-full px-2 text-[11px]'
export const CHIP_IDLE = 'bg-black/[0.045] text-zinc-600 dark:bg-white/[0.07] dark:text-zinc-300'
export const CHIP_ACTIVE = 'bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300'
export const CHIP = `${CHIP_BASE} ${CHIP_IDLE} py-0.5`
