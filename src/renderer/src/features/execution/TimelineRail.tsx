import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { TimelineMilestone } from '@shared/types'
import { useReducedMotion } from '../../components/ui/motion'

export interface TimelineRailProps {
  milestones: TimelineMilestone[]
  targetDate: string
  activeId: string | null
  flashedId: string | null
  onSelectMilestone: (id: string) => void
  onOpenProjectParams?: () => void
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function parseLocalDate(raw: string): Date | null {
  if (!raw) return null
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) {
    const y = Number(match[1])
    const m = Number(match[2])
    const d = Number(match[3])
    const dt = new Date(y, m - 1, d)
    if (
      Number.isNaN(dt.getTime()) ||
      dt.getFullYear() !== y ||
      dt.getMonth() !== m - 1 ||
      dt.getDate() !== d
    ) {
      return null
    }
    return dt
  }
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) return null
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate())
}

export function getLocalToday(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function getDaysUntilDate(raw: string): number | null {
  const target = parseLocalDate(raw)
  if (!target) return null
  const today = getLocalToday()
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

function formatShortDateWithWeekday(
  targetDate: Date,
  daysBeforeEvent: number
): { date: string; weekday: string } {
  const dt = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate())
  dt.setDate(dt.getDate() - daysBeforeEvent)
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  return {
    date: `${mm}-${dd}`,
    weekday: WEEKDAYS[dt.getDay()]
  }
}

function computeGapPx(deltaDays: number): { gap: number; isBroken: boolean } {
  if (deltaDays > 20) {
    return { gap: 72, isBroken: true }
  }
  const clamped = Math.max(48, Math.min(116, Math.round(deltaDays * 6)))
  return { gap: clamped, isBroken: false }
}

interface PositionedNode {
  ms: TimelineMilestone
  y: number
  isPhaseStart: boolean
  isPhaseEnd: boolean
  phaseRunStartY: number
  phaseRunEndY: number
  isPast: boolean
  isNext: boolean
  shortDate: string | null
  weekday: string | null
}

interface AxisBreak {
  id: string
  y: number
  deltaDays: number
}

/**
 * Architectural vertical countdown rail with real-day spacing, axis break marks,
 * phase brackets, interpolated today line, and smooth vertical repositioning on edit.
 */
export const TimelineRail: React.FC<TimelineRailProps> = ({
  milestones,
  targetDate,
  activeId,
  flashedId,
  onSelectMilestone,
  onOpenProjectParams
}) => {
  const reduced = useReducedMotion()
  const [drawn, setDrawn] = useState(reduced)
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({})

  useEffect(() => {
    if (reduced) {
      setDrawn(true)
      return
    }
    const raf = requestAnimationFrame(() => setDrawn(true))
    return () => cancelAnimationFrame(raf)
  }, [reduced])

  const parsedTarget = useMemo(() => parseLocalDate(targetDate), [targetDate])
  const daysUntilEvent = useMemo(() => getDaysUntilDate(targetDate), [targetDate])
  const hasTargetDate = parsedTarget !== null && daysUntilEvent !== null

  const sorted = useMemo(
    () => [...milestones].sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent),
    [milestones]
  )

  const layout = useMemo(() => {
    const topPadding = 24
    const anchorExtraBottom = 36

    const rawNodes: Array<{
      ms: TimelineMilestone
      y: number
      isPast: boolean
      isNext: boolean
      shortDate: string | null
      weekday: string | null
    }> = []
    const breaks: AxisBreak[] = []

    let currentY = topPadding
    let nextAssigned = false

    // Identify the next upcoming milestone (smallest daysBeforeEvent <= daysUntilEvent? No!
    // Soonest upcoming milestone from today is the LARGEST daysBeforeEvent that is <= daysUntilEvent.)
    let nextId: string | null = null
    if (hasTargetDate && daysUntilEvent !== null) {
      for (const ms of sorted) {
        if (ms.daysBeforeEvent <= daysUntilEvent) {
          nextId = ms.id
          break
        }
      }
    }

    sorted.forEach((ms, idx) => {
      if (idx > 0) {
        const prev = sorted[idx - 1]
        const delta = prev.daysBeforeEvent - ms.daysBeforeEvent
        const { gap, isBroken } = computeGapPx(delta)
        if (isBroken) {
          breaks.push({
            id: `brk-${prev.id}-${ms.id}`,
            y: currentY + gap / 2,
            deltaDays: delta
          })
        }
        currentY += gap
      }

      const isPast = hasTargetDate && daysUntilEvent !== null && ms.daysBeforeEvent > daysUntilEvent
      const isNext = !nextAssigned && ms.id === nextId
      if (isNext) nextAssigned = true

      const cal = parsedTarget ? formatShortDateWithWeekday(parsedTarget, ms.daysBeforeEvent) : null

      rawNodes.push({
        ms,
        y: currentY,
        isPast,
        isNext,
        shortDate: cal?.date ?? null,
        weekday: cal?.weekday ?? null
      })
    })

    // D-0 event day anchor at bottom
    let anchorY = currentY
    if (sorted.length > 0) {
      const last = sorted[sorted.length - 1]
      const deltaToEvent = Math.max(0, last.daysBeforeEvent)
      const { gap, isBroken } = computeGapPx(deltaToEvent)
      const resolvedGap = deltaToEvent === 0 ? 52 : Math.max(52, gap)
      if (isBroken) {
        breaks.push({
          id: `brk-${last.id}-event`,
          y: currentY + resolvedGap / 2,
          deltaDays: deltaToEvent
        })
      }
      anchorY = currentY + resolvedGap
    }

    // Compute phase brackets for consecutive identical phases
    const phaseRuns: Array<{ phase: string; startIdx: number; endIdx: number }> = []
    rawNodes.forEach((node, idx) => {
      const prevRun = phaseRuns[phaseRuns.length - 1]
      if (prevRun && prevRun.phase === node.ms.phase) {
        prevRun.endIdx = idx
      } else {
        phaseRuns.push({ phase: node.ms.phase, startIdx: idx, endIdx: idx })
      }
    })

    const nodes: PositionedNode[] = rawNodes.map((n, idx) => {
      const run = phaseRuns.find((r) => idx >= r.startIdx && idx <= r.endIdx)!
      return {
        ...n,
        isPhaseStart: idx === run.startIdx,
        isPhaseEnd: idx === run.endIdx,
        phaseRunStartY: rawNodes[run.startIdx].y,
        phaseRunEndY: rawNodes[run.endIdx].y
      }
    })

    // Interpolate today line Y position based on daysUntilEvent
    let todayY: number | null = null
    let todayLabel = ''
    if (hasTargetDate && daysUntilEvent !== null) {
      if (daysUntilEvent === 0) {
        todayLabel = '今天 · 开展日'
        todayY = anchorY
      } else if (daysUntilEvent < 0) {
        todayLabel = `今天 · 已过 ${Math.abs(daysUntilEvent)} 天`
        todayY = anchorY + 20
      } else {
        todayLabel = `今天 · D-${daysUntilEvent}`
        if (nodes.length === 0) {
          todayY = topPadding
        } else if (daysUntilEvent > nodes[0].ms.daysBeforeEvent) {
          todayY = Math.max(4, nodes[0].y - 26)
        } else if (daysUntilEvent === nodes[0].ms.daysBeforeEvent) {
          todayY = Math.max(12, nodes[0].y - 16)
        } else if (daysUntilEvent < nodes[nodes.length - 1].ms.daysBeforeEvent) {
          const last = nodes[nodes.length - 1]
          const span = Math.max(1, last.ms.daysBeforeEvent)
          const ratio = (last.ms.daysBeforeEvent - daysUntilEvent) / span
          todayY = last.y + ratio * (anchorY - last.y)
        } else {
          // Find bracketing pair
          for (let i = 0; i < nodes.length - 1; i++) {
            const hi = nodes[i]
            const lo = nodes[i + 1]
            if (daysUntilEvent === hi.ms.daysBeforeEvent) {
              todayY = hi.y - 16
              break
            }
            if (daysUntilEvent === lo.ms.daysBeforeEvent) {
              todayY = lo.y - 16
              break
            }
            if (daysUntilEvent < hi.ms.daysBeforeEvent && daysUntilEvent > lo.ms.daysBeforeEvent) {
              const span = Math.max(1, hi.ms.daysBeforeEvent - lo.ms.daysBeforeEvent)
              const ratio = (hi.ms.daysBeforeEvent - daysUntilEvent) / span
              todayY = hi.y + ratio * (lo.y - hi.y)
              break
            }
          }
        }
      }
    }

    const totalHeight = Math.max(anchorY, todayY ?? 0) + anchorExtraBottom

    return { nodes, breaks, phaseRuns, anchorY, todayY, todayLabel, totalHeight }
  }, [sorted, parsedTarget, hasTargetDate, daysUntilEvent])

  const eventDateCal = useMemo(() => {
    if (!parsedTarget) return null
    return formatShortDateWithWeekday(parsedTarget, 0)
  }, [parsedTarget])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, idx: number, id: string): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelectMilestone(id)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const next = sorted[idx + 1]
      if (next) itemRefs.current[next.id]?.focus()
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      const prev = sorted[idx - 1]
      if (prev) itemRefs.current[prev.id]?.focus()
    }
  }

  const axisTop = 14
  const axisTotalLength = Math.max(24, layout.anchorY - axisTop)
  const pastAxisLength =
    layout.todayY !== null
      ? Math.max(0, Math.min(axisTotalLength, layout.todayY - axisTop))
      : 0

  return (
    <div className="max-w-[820px] space-y-4">
      {!hasTargetDate && (
        <div className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg border border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.025] text-[12px] text-zinc-500 dark:text-zinc-400">
          <span>未设置开展日期，暂隐藏具体日历与今天线</span>
          {onOpenProjectParams && (
            <button
              type="button"
              onClick={onOpenProjectParams}
              className="ae-press text-[#225d4e] dark:text-emerald-300 hover:underline font-medium shrink-0"
            >
              设置开展日期
            </button>
          )}
        </div>
      )}

      <div
        className="relative w-full"
        style={{ height: `${layout.totalHeight}px` }}
        role="list"
        aria-label="倒排里程碑时间轴"
      >
        {/* Full main axis (future hairline) */}
        <div
          aria-hidden="true"
          style={{
            left: '112px',
            top: `${axisTop}px`,
            height: `${axisTotalLength}px`,
            transformOrigin: 'top',
            transform: drawn ? 'scaleY(1)' : 'scaleY(0)',
            transition: reduced ? 'none' : 'transform 500ms var(--ease-out-expo)'
          }}
          className="absolute w-px bg-black/[0.11] dark:bg-white/[0.13] pointer-events-none"
        />

        {/* Elapsed axis above today line (solid) */}
        {hasTargetDate && pastAxisLength > 0 && (
          <div
            aria-hidden="true"
            style={{
              left: '112px',
              top: `${axisTop}px`,
              height: `${pastAxisLength}px`,
              transformOrigin: 'top',
              transform: drawn ? 'scaleY(1)' : 'scaleY(0)',
              transition: reduced
                ? 'none'
                : 'transform 500ms var(--ease-out-expo), height 300ms var(--ease-move)'
            }}
            className="absolute w-px bg-zinc-400 dark:bg-zinc-500 pointer-events-none"
          />
        )}

        {/* Phase brackets for consecutive identical phases */}
        {layout.phaseRuns.map((run) => {
          const startNode = layout.nodes[run.startIdx]
          const endNode = layout.nodes[run.endIdx]
          if (!startNode || !endNode) return null
          const top = startNode.y - 10
          const height = Math.max(20, endNode.y - startNode.y + 20)
          return (
            <div
              key={`phase-${run.phase}-${startNode.ms.id}`}
              aria-hidden="true"
              style={{
                left: '0px',
                top: 0,
                height: `${height}px`,
                transform: `translate3d(0, ${top}px, 0)`,
                transition: reduced
                  ? 'none'
                  : 'transform 300ms var(--ease-move), height 300ms var(--ease-move)'
              }}
              className="absolute w-[2px] rounded-full bg-black/[0.13] dark:bg-white/[0.16] pointer-events-none"
            />
          )
        })}

        {/* Axis break marks (≈) for deltaDays > 20 */}
        {layout.breaks.map((brk) => (
          <div
            key={brk.id}
            aria-hidden="true"
            title={`间隔 ${brk.deltaDays} 天`}
            style={{
              left: '112px',
              top: 0,
              transform: `translate3d(-50%, ${brk.y - 9}px, 0)`
            }}
            className="absolute px-1 py-0.5 leading-none font-mono text-[11px] text-zinc-500 dark:text-zinc-400 bg-[#F7F7F5] dark:bg-[#111214] select-none pointer-events-none"
          >
            ≈
          </div>
        ))}

        {/* Interpolated Today dashed line */}
        {layout.todayY !== null && (
          <div
            aria-hidden="true"
            style={{
              top: 0,
              transform: `translate3d(0, ${layout.todayY}px, 0)`,
              transition: reduced ? 'none' : 'transform 300ms var(--ease-move)'
            }}
            className="absolute left-0 right-0 flex items-center pointer-events-none z-10"
          >
            <span className="w-[96px] pr-1 text-right text-[10.5px] font-medium tabular-nums text-[#225d4e] dark:text-emerald-300 bg-[#F7F7F5] dark:bg-[#111214] leading-none shrink-0">
              {layout.todayLabel}
            </span>
            <div className="flex-1 ml-2 border-t border-dashed border-[#225d4e]/55 dark:border-emerald-400/55" />
          </div>
        )}

        {/* Milestone nodes positioned by exact Y coordinate */}
        {layout.nodes.map((node, idx) => {
          const { ms } = node
          const isSelected = activeId === ms.id
          const isFlashed = flashedId === ms.id
          const hasRisk = Boolean(ms.riskWarning?.trim())

          const nodeBoxClass = node.isPast
            ? 'bg-zinc-400 border-zinc-400 dark:bg-zinc-500 dark:border-zinc-500'
            : hasRisk && !node.isNext
              ? 'bg-[#F7F7F5] dark:bg-[#111214] border-amber-500 dark:border-amber-400'
              : node.isNext
                ? `bg-[#F7F7F5] dark:bg-[#111214] ${
                    hasRisk
                      ? 'border-amber-500 dark:border-amber-400'
                      : 'border-[#225d4e] dark:border-emerald-400'
                  } ring-[3px] ring-[#225d4e]/15 dark:ring-emerald-400/20`
                : 'bg-[#F7F7F5] dark:bg-[#111214] border-zinc-400 dark:border-zinc-500'

          const fadeDelay = reduced ? 0 : Math.min(idx, 12) * 30

          return (
            <div
              key={ms.id}
              ref={(el) => {
                itemRefs.current[ms.id] = el
              }}
              role="button"
              tabIndex={0}
              data-milestone-id={ms.id}
              aria-current={node.isNext ? 'step' : undefined}
              onClick={() => onSelectMilestone(ms.id)}
              onKeyDown={(e) => handleKeyDown(e, idx, ms.id)}
              style={{
                top: 0,
                transform: `translate3d(0, ${node.y - 20}px, 0)`,
                opacity: drawn ? 1 : 0,
                transition: reduced
                  ? 'none'
                  : `transform 300ms var(--ease-move), opacity 220ms var(--ease-out-expo) ${fadeDelay}ms`
              }}
              className={`group absolute left-0 right-0 h-[40px] flex items-center cursor-pointer rounded-md focus-visible:outline-1 focus-visible:outline-[#225d4e]/60 dark:focus-visible:outline-emerald-400/60 ${
                isFlashed ? 'ae-row-flash' : ''
              }`}
            >
              {/* Left slot: D-xx & MM-DD 周x */}
              <div className="w-[96px] pr-2 text-right shrink-0 flex flex-col justify-center">
                <span
                  className={`font-mono text-[14px] font-semibold tabular-nums leading-tight ${
                    node.isPast
                      ? 'text-zinc-500 dark:text-zinc-400'
                      : node.isNext
                        ? 'text-[#225d4e] dark:text-emerald-300'
                        : 'text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  D-{ms.daysBeforeEvent}
                </span>
                {node.shortDate && (
                  <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400 leading-tight mt-0.5">
                    {node.shortDate} {node.weekday}
                  </span>
                )}
              </div>

              {/* 7px architectural square node centered on 112px axis */}
              <div
                aria-hidden="true"
                className="w-[32px] shrink-0 flex items-center justify-center relative z-10"
              >
                <span
                  className={`block w-[7px] h-[7px] rounded-[1px] border transition-transform duration-150 group-hover:scale-125 ${nodeBoxClass}`}
                />
              </div>

              {/* Content slot starting around 132px */}
              <div
                className={`flex-1 min-w-0 flex items-center justify-between gap-3 py-1 px-2 -mx-1 rounded-md transition-colors ${
                  isSelected
                    ? 'bg-[#225d4e]/[0.07] dark:bg-emerald-400/[0.10]'
                    : 'group-hover:bg-black/[0.025] dark:group-hover:bg-white/[0.03]'
                }`}
              >
                <div className="min-w-0 flex flex-col justify-center">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[13.5px] font-medium truncate transition-colors ${
                        node.isPast
                          ? 'text-zinc-500 dark:text-zinc-400'
                          : 'text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300'
                      }`}
                    >
                      {ms.title}
                    </span>
                    {node.isNext && (
                      <span className="text-[10.5px] font-medium text-[#225d4e] dark:text-emerald-300 bg-[#225d4e]/[0.09] dark:bg-emerald-400/15 px-1.5 py-px rounded-[3px] shrink-0">
                        下一步
                      </span>
                    )}
                    {hasRisk && (
                      <span
                        title={ms.riskWarning}
                        aria-label={`风险提示：${ms.riskWarning}`}
                        className="inline-flex shrink-0"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate leading-tight mt-0.5">
                    {node.isPhaseStart && <span>{ms.phase}</span>}
                    {node.isPhaseStart && ms.ownerRole && <span aria-hidden="true">·</span>}
                    {ms.ownerRole && <span>{ms.ownerRole}</span>}
                  </div>
                </div>

                {ms.deliverable && (
                  <span className="hidden md:inline text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate max-w-[200px] shrink-0">
                    {ms.deliverable}
                  </span>
                )}
              </div>
            </div>
          )
        })}

        {/* D-0 Event day anchor at bottom */}
        <div
          style={{
            top: 0,
            transform: `translate3d(0, ${layout.anchorY - 16}px, 0)`,
            transition: reduced ? 'none' : 'transform 300ms var(--ease-move)'
          }}
          className="absolute left-0 right-0 h-[32px] flex items-center"
        >
          <div className="w-[96px] pr-2 text-right shrink-0">
            <span className="font-mono text-[14px] font-bold tabular-nums text-[#225d4e] dark:text-emerald-300">
              D-0
            </span>
          </div>
          <div
            aria-hidden="true"
            className="w-[32px] shrink-0 flex items-center justify-center relative z-10"
          >
            <span className="block w-[9px] h-[9px] rounded-[1px] bg-[#225d4e] dark:bg-emerald-400" />
          </div>
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 pl-1">
            <span>开展</span>
            {eventDateCal && (
              <span className="text-[12px] font-normal tabular-nums text-zinc-500 dark:text-zinc-400">
                {eventDateCal.date} {eventDateCal.weekday}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
