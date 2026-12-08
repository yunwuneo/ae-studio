import { useId, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import type { LibraryCategory } from '@shared/types'
import { CATEGORY_LABELS, CHIP, ICON_BUTTON, INPUT } from './constants'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">{label}</span>
      {children}
    </label>
  )
}

export function CategoryOptions({ all = false }: { all?: boolean }) {
  return (
    <>
      {all && <option value="all">全部分类</option>}
      {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </>
  )
}

export function BrandInput({ value, brands, onChange, onBlur }: {
  value: string
  brands: string[]
  onChange: (value: string) => void
  onBlur?: () => void
}) {
  const listId = useId()
  return (
    <Field label="参考标杆品牌">
      <input
        className={`${INPUT} w-full`}
        value={value}
        maxLength={120}
        list={listId}
        placeholder="案例本身的品牌"
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      <datalist id={listId}>{brands.map((brand) => <option key={brand} value={brand} />)}</datalist>
    </Field>
  )
}

export function CategoryField({ value, onChange }: {
  value: LibraryCategory
  onChange: (category: LibraryCategory) => void
}) {
  return (
    <Field label="业务分类">
      <select className={`${INPUT} w-full`} value={value} onChange={(event) => onChange(event.target.value as LibraryCategory)}>
        <CategoryOptions />
      </select>
    </Field>
  )
}

export function StringChips({ label, values, onChange, maxCount, maxLength, multiline = false }: {
  label: string
  values: string[]
  onChange: (values: string[]) => void
  maxCount: number
  maxLength: number
  multiline?: boolean
}) {
  const [draft, setDraft] = useState('')
  function add(): void {
    const value = draft.trim()
    if (!value || values.length >= maxCount) return
    if (!values.includes(value)) onChange([...values, value])
    setDraft('')
  }
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">{label}</div>
      {values.length > 0 && (
        <div className={`flex gap-1 ${multiline ? 'flex-col' : 'flex-wrap'}`}>
          {values.map((value, index) => (
            <span key={`${index}-${value}`} className={multiline ? 'flex min-w-0 items-start justify-between gap-2 rounded-lg bg-black/[0.045] px-2 py-1 text-xs text-zinc-600 dark:bg-white/[0.07] dark:text-zinc-300' : CHIP}>
              <span className="min-w-0 break-words">{value}</span>
              <button type="button" className="shrink-0" aria-label={`移除 ${value}`} onClick={() => onChange(values.filter((_, position) => position !== index))}><X className="size-3" /></button>
            </span>
          ))}
        </div>
      )}
      {values.length < maxCount && (
        <div className="flex items-center gap-1">
          <input
            className={`${INPUT} flex-1`}
            placeholder={`添加${label}`}
            aria-label={`添加${label}`}
            value={draft}
            maxLength={maxLength}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return
              event.preventDefault()
              add()
            }}
          />
          <button type="button" className={ICON_BUTTON} aria-label={`添加${label}`} disabled={!draft.trim()} onClick={add}><Plus className="size-4" /></button>
        </div>
      )}
    </div>
  )
}
