import type { ClientProfile, LibraryCategory, LibraryItemKind, Project } from '@shared/types'
import { ASSET_KINDS, CATEGORY_LABELS, CHIP_ACTIVE, CHIP_BASE, CHIP_IDLE, DIVIDER, INPUT_BASE } from './constants'

export interface LibraryFilters {
  scope: 'all' | 'library' | 'pending'
  kind: LibraryItemKind | 'all'
  category: LibraryCategory | 'all'
  clientId: string
  projectId: string
  sort: 'updated' | 'created' | 'thoughts'
}

export const DEFAULT_FILTERS: LibraryFilters = {
  scope: 'all', kind: 'all', category: 'all', clientId: '', projectId: '', sort: 'updated'
}

interface Props {
  value: LibraryFilters
  clients: ClientProfile[]
  projects: Project[]
  count: number
  canReset: boolean
  onChange: (value: Partial<LibraryFilters>) => void
  onReset: () => void
}

export function LibraryFilterBar({ value, clients, projects, count, canReset, onChange, onReset }: Props) {
  const kinds = Object.entries(ASSET_KINDS) as [LibraryItemKind, (typeof ASSET_KINDS)[LibraryItemKind]][]
  const categories = Object.entries(CATEGORY_LABELS) as [LibraryCategory, string][]
  const chipClass = (active: boolean) => `${CHIP_BASE} py-1 transition-colors ${active ? CHIP_ACTIVE : `${CHIP_IDLE} hover:bg-black/[0.08] dark:hover:bg-white/[0.10]`}`
  const compactInput = `${INPUT_BASE} px-2.5 py-1 text-[11.5px]`

  return (
    <div className={`space-y-2.5 border-t bg-zinc-50/75 px-5 py-3 dark:bg-[#141518]/75 ${DIVIDER}`}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="资产形态">
          <span className="text-[11px] text-zinc-400 mr-1">形态</span>
          <button type="button" className={chipClass(value.kind === 'all')} aria-pressed={value.kind === 'all'} onClick={() => onChange({ kind: 'all' })}>全部</button>
          {kinds.map(([kind, { label, icon: Icon }]) => (
            <button type="button" key={kind} className={chipClass(value.kind === kind)} aria-pressed={value.kind === kind} onClick={() => onChange({ kind })}>
              <Icon className="size-3" />{label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select className={`${compactInput} max-w-36`} aria-label="关联客户" value={value.clientId} onChange={(event) => onChange({ clientId: event.target.value })}>
            <option value="">全部客户</option>
            {clients.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          <select className={`${compactInput} max-w-36`} aria-label="关联项目" value={value.projectId} onChange={(event) => onChange({ projectId: event.target.value })}>
            <option value="">全部项目</option>
            {projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          <select className={compactInput} aria-label="排序" value={value.sort} onChange={(event) => onChange({ sort: event.target.value as LibraryFilters['sort'] })}>
            <option value="updated">最近更新</option>
            <option value="created">最近收录</option>
            <option value="thoughts">想法最多</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="业务分类">
          <span className="text-[11px] text-zinc-400 mr-1">分类</span>
          <button type="button" className={chipClass(value.category === 'all')} aria-pressed={value.category === 'all'} onClick={() => onChange({ category: 'all' })}>全部</button>
          {categories.map(([category, label]) => (
            <button type="button" key={category} className={chipClass(value.category === category)} aria-pressed={value.category === category} onClick={() => onChange({ category })}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
          <span aria-live="polite">共 {count} 条</span>
          {canReset && (
            <button type="button" className="font-medium text-[#225d4e] hover:underline dark:text-emerald-300" onClick={onReset}>
              重置筛选
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
