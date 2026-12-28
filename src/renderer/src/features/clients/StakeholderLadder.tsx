import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Trash2, User } from 'lucide-react'
import type { StakeholderDecisionPower, StakeholderProfile } from '@shared/types'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import {
  CLIENT_BTN_GHOST,
  CLIENT_INPUT,
  CLIENT_TEXTAREA,
  DECISION_POWER_META
} from './clientConstants'

const POWER_ORDER: StakeholderDecisionPower[] = [
  'final',
  'key_influencer',
  'executor',
  'procurement'
]

interface Props {
  stakeholders: StakeholderProfile[]
  onPatch: (id: string, patch: Partial<StakeholderProfile>, immediate?: boolean) => void
  onDelete: (id: string) => void
  autoEditId?: string | null
  onAutoEditHandled?: () => void
}

interface DragState {
  pointerId: number
  id: string
  name: string
  role: string
  power: StakeholderDecisionPower
  hasTaboos: boolean
  startX: number
  startY: number
  x: number
  y: number
  active: boolean
  hoverPower: StakeholderDecisionPower | null
}

function getInitial(name: string): string {
  const trimmed = name.trim()
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : '?'
}

export const StakeholderLadder: React.FC<Props> = ({
  stakeholders,
  onPatch,
  onDelete,
  autoEditId,
  onAutoEditHandled
}) => {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const confirmTimerRef = useRef<number | null>(null)
  const colRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const [drag, setDrag] = useState<DragState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  dragRef.current = drag
  const onPatchRef = useRef(onPatch)
  onPatchRef.current = onPatch
  const isDragging = Boolean(drag)

  useEffect(() => {
    if (autoEditId && stakeholders.some((s) => s.id === autoEditId)) {
      setEditingId(autoEditId)
      setConfirmDelete(false)
      onAutoEditHandled?.()
    }
  }, [autoEditId, stakeholders, onAutoEditHandled])

  useEffect(() => {
    setConfirmDelete(false)
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
  }, [editingId])

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current)
    }
  }, [])

  const findColumnAt = (clientX: number, clientY: number): StakeholderDecisionPower | null => {
    for (const power of POWER_ORDER) {
      const el = colRefs.current[power]
      if (!el) continue
      const rect = el.getBoundingClientRect()
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return power
      }
    }
    return null
  }

  useEffect(() => {
    if (!isDragging) return

    const onPointerMove = (e: PointerEvent): void => {
      const cur = dragRef.current
      if (!cur || e.pointerId !== cur.pointerId) return
      const dx = e.clientX - cur.startX
      const dy = e.clientY - cur.startY
      const active = cur.active || Math.hypot(dx, dy) > 5
      const hoverPower = active ? findColumnAt(e.clientX, e.clientY) : null
      setDrag((prev) =>
        prev && prev.pointerId === e.pointerId
          ? {
              ...prev,
              x: e.clientX,
              y: e.clientY,
              active,
              hoverPower
            }
          : prev
      )
    }

    const onPointerUp = (e: PointerEvent): void => {
      const cur = dragRef.current
      if (!cur || e.pointerId !== cur.pointerId) return
      dragRef.current = null
      setDrag(null)
      if (cur.active) {
        if (cur.hoverPower && cur.hoverPower !== cur.power) {
          onPatchRef.current(cur.id, { decisionPower: cur.hoverPower }, true)
        }
      } else {
        setEditingId(cur.id)
      }
    }

    const onPointerCancel = (e: PointerEvent): void => {
      const cur = dragRef.current
      if (!cur || e.pointerId !== cur.pointerId) return
      dragRef.current = null
      setDrag(null)
    }

    const onWindowBlur = (): void => {
      dragRef.current = null
      setDrag(null)
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        dragRef.current = null
        setDrag(null)
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('blur', onWindowBlur)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('blur', onWindowBlur)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isDragging])

  const editingStakeholder = editingId
    ? stakeholders.find((s) => s.id === editingId) || null
    : null

  const grouped = POWER_ORDER.reduce<Record<StakeholderDecisionPower, StakeholderProfile[]>>(
    (acc, key) => {
      acc[key] = stakeholders.filter((s) => (s.decisionPower || 'executor') === key)
      return acc
    },
    { final: [], key_influencer: [], executor: [], procurement: [] }
  )

  const handleDeleteClick = (): void => {
    if (!editingStakeholder) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmDelete(false)
        confirmTimerRef.current = null
      }, 3000)
      return
    }
    const id = editingStakeholder.id
    setEditingId(null)
    onDelete(id)
  }

  if (stakeholders.length === 0) {
    return (
      <div className="py-14 text-center border-y border-black/[0.07] dark:border-white/[0.08] space-y-2">
        <User className="w-5 h-5 mx-auto text-zinc-300 dark:text-zinc-600" />
        <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">尚未录入决策人</p>
      </div>
    )
  }

  return (
    <>
      <div className="border-t border-b border-black/[0.07] dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-black/[0.07] dark:divide-white/[0.08]">
        {POWER_ORDER.map((power) => {
          const list = grouped[power]
          const isDropTarget = Boolean(drag?.active && drag.hoverPower === power && drag.power !== power)
          const meta = DECISION_POWER_META[power]

          return (
            <div
              key={power}
              ref={(el) => {
                colRefs.current[power] = el
              }}
              data-power-col={power}
              className={`min-h-[168px] p-3.5 transition-colors duration-150 ${
                isDropTarget
                  ? 'bg-[#225d4e]/[0.045] dark:bg-emerald-400/[0.06]'
                  : 'bg-transparent'
              }`}
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-black/[0.05] dark:border-white/[0.06]">
                <span className="text-[11.5px] font-medium text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                  {power === 'final' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400 shrink-0" />
                  )}
                  {meta.label}
                </span>
                <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {list.length}
                </span>
              </div>

              <div className="space-y-2">
                {list.length === 0 ? (
                  <div
                    className={`py-6 text-center text-[11px] rounded-lg border border-dashed transition-colors ${
                      isDropTarget
                        ? 'border-[#225d4e]/40 text-[#225d4e] dark:border-emerald-400/40 dark:text-emerald-300'
                        : 'border-black/[0.07] dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {isDropTarget ? '松手移至此列' : '拖入名牌'}
                  </div>
                ) : (
                  list.map((st) => {
                    const isBeingDragged = Boolean(drag?.active && drag.id === st.id)
                    const hasTaboos = Boolean(st.taboos?.trim())
                    const isFinal = power === 'final'

                    return (
                      <button
                        key={st.id}
                        type="button"
                        aria-label={`${st.name || '未命名'} · ${st.role || '未填职务'} · ${meta.label}${
                          hasTaboos ? ' · 有个人雷区' : ''
                        }`}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return
                          setDrag({
                            pointerId: e.pointerId,
                            id: st.id,
                            name: st.name,
                            role: st.role,
                            power,
                            hasTaboos,
                            startX: e.clientX,
                            startY: e.clientY,
                            x: e.clientX,
                            y: e.clientY,
                            active: false,
                            hoverPower: power
                          })
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setEditingId(st.id)
                          }
                        }}
                        className={`ae-chip-in ae-press group relative w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg border select-none touch-none cursor-grab active:cursor-grabbing ${
                          isBeingDragged
                            ? 'opacity-30 border-dashed border-[#225d4e]/50 bg-transparent'
                            : 'border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/45 dark:hover:border-emerald-400/40'
                        }`}
                      >
                        {hasTaboos && (
                          <span
                            title="已标注个人雷区"
                            className="absolute top-1.5 right-1.5 w-[5px] h-[5px] rounded-full bg-amber-500 dark:bg-amber-400"
                          />
                        )}

                        <span
                          className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[11px] font-medium border border-black/[0.09] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#1E2025] text-zinc-700 dark:text-zinc-200 ${
                            isFinal
                              ? 'ring-2 ring-[#225d4e]/35 dark:ring-emerald-400/40 ring-offset-1 ring-offset-white dark:ring-offset-[#17181B]'
                              : ''
                          }`}
                        >
                          {getInitial(st.name)}
                        </span>

                        <span className="min-w-0 flex-1 pr-2">
                          <span className="block text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {st.name || '未命名'}
                          </span>
                          <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {st.role || '待补充职务'}
                          </span>
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Pointer-driven floating drag preview */}
      {drag?.active &&
        createPortal(
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${drag.x + 10}px, ${drag.y - 18}px, 0) scale(1.02)`
            }}
            className="fixed top-0 left-0 z-[90] pointer-events-none w-48 flex items-center gap-2.5 px-2.5 py-2 rounded-lg border border-[#225d4e]/45 dark:border-emerald-400/45 bg-white/92 dark:bg-[#1C1E23]/92 backdrop-blur-sm opacity-90 shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
          >
            <span className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[11px] font-medium border border-black/[0.09] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#1E2025] text-zinc-700 dark:text-zinc-200">
              {getInitial(drag.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {drag.name || '未命名'}
              </span>
              <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {drag.role || '待补充职务'}
              </span>
            </span>
          </div>,
          document.body
        )}

      {/* Stakeholder Full Detail Drawer */}
      <SlideOverDrawer
        open={Boolean(editingStakeholder)}
        title={editingStakeholder?.name || '决策人档案'}
        subtitle={
          editingStakeholder
            ? `${editingStakeholder.role || '未填职务'} · ${
                DECISION_POWER_META[editingStakeholder.decisionPower || 'executor'].label
              }`
            : undefined
        }
        widthClass="w-[460px]"
        onClose={() => setEditingId(null)}
        headerActions={
          editingStakeholder ? (
            <button
              type="button"
              onClick={handleDeleteClick}
              aria-label={confirmDelete ? '再点一次确认删除决策人' : '移除此决策人'}
              title={confirmDelete ? '再点一次确认删除' : '移除此决策人'}
              className={`ae-press h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11.5px] transition-colors ${
                confirmDelete
                  ? 'bg-rose-500/[0.12] text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-500/40 font-medium'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {confirmDelete && <span>确认删除</span>}
            </button>
          ) : undefined
        }
        footer={
          <button
            type="button"
            onClick={() => setEditingId(null)}
            className={CLIENT_BTN_GHOST}
          >
            完成
          </button>
        }
      >
        {editingStakeholder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <DrawerField label="姓名">
                <input
                  data-autofocus
                  value={editingStakeholder.name}
                  onChange={(e) => onPatch(editingStakeholder.id, { name: e.target.value })}
                  placeholder="姓名"
                  className={`${CLIENT_INPUT} w-full font-medium`}
                />
              </DrawerField>
              <DrawerField label="职务">
                <input
                  value={editingStakeholder.role}
                  onChange={(e) => onPatch(editingStakeholder.id, { role: e.target.value })}
                  placeholder="例如：品牌市场总监"
                  className={`${CLIENT_INPUT} w-full`}
                />
              </DrawerField>
            </div>

            <DrawerField label="决策权角色">
              <SegmentedControl<StakeholderDecisionPower>
                semantics="radio"
                size="xs"
                fullWidth
                ariaLabel="决策权角色"
                value={editingStakeholder.decisionPower || 'executor'}
                onChange={(decisionPower) =>
                  onPatch(editingStakeholder.id, { decisionPower }, true)
                }
                options={POWER_ORDER.map((key) => ({
                  value: key,
                  label: DECISION_POWER_META[key].label
                }))}
              />
            </DrawerField>

            <DrawerField label="联系方式 / 对接节奏">
              <input
                value={editingStakeholder.contactInfo || ''}
                onChange={(e) =>
                  onPatch(editingStakeholder.id, { contactInfo: e.target.value })
                }
                placeholder="仅存本地，例如微信备注或可致电时段"
                className={`${CLIENT_INPUT} w-full`}
              />
            </DrawerField>

            <DrawerField label="审美与调性偏好">
              <textarea
                rows={2}
                value={editingStakeholder.aestheticPref}
                onChange={(e) =>
                  onPatch(editingStakeholder.id, { aestheticPref: e.target.value })
                }
                placeholder="偏爱什么风格、材质、参考品牌…"
                className={`${CLIENT_TEXTAREA} w-full`}
              />
            </DrawerField>

            <DrawerField label="核心考核 KPI 与关切点">
              <textarea
                rows={2}
                value={editingStakeholder.coreConcern}
                onChange={(e) =>
                  onPatch(editingStakeholder.id, { coreConcern: e.target.value })
                }
                placeholder="看重社媒声量、私域拉新、成交转化还是成本复用…"
                className={`${CLIENT_TEXTAREA} w-full`}
              />
            </DrawerField>

            <DrawerField label="沟通与汇报习惯">
              <textarea
                rows={2}
                value={editingStakeholder.communicationStyle || ''}
                onChange={(e) =>
                  onPatch(editingStakeholder.id, { communicationStyle: e.target.value })
                }
                placeholder="例如：先看结论和参考图，反感冗长铺垫…"
                className={`${CLIENT_TEXTAREA} w-full`}
              />
            </DrawerField>

            <DrawerField label="个人雷区 / 避坑提醒">
              <textarea
                rows={2}
                value={editingStakeholder.taboos || ''}
                onChange={(e) =>
                  onPatch(editingStakeholder.id, { taboos: e.target.value })
                }
                placeholder="最反感的方案套路、材质或表述…"
                className={`${CLIENT_TEXTAREA} w-full`}
              />
            </DrawerField>
          </div>
        )}
      </SlideOverDrawer>
    </>
  )
}

const DrawerField: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children
}) => (
  <div className="space-y-1.5">
    <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
      {label}
    </label>
    {children}
  </div>
)
