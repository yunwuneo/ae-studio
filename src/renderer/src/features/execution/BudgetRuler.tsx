import React, { useEffect, useState } from 'react'
import { useCountUp, useReducedMotion } from '../../components/ui/motion'

export interface BudgetRulerProps {
  totalMin: number
  totalMax: number
  budgetMin: number
  budgetMax: number
  baselineMin?: number
  baselineMax?: number
  isSimulating?: boolean
  summaryNotes?: string
  isReplanning?: boolean
}

function formatWanCompact(yuan: number): string {
  const abs = Math.abs(yuan)
  if (abs === 0) return '¥0'
  if (abs >= 10000) {
    const wan = abs / 10000
    const text = wan >= 100 ? Math.round(wan).toString() : wan.toFixed(1).replace(/\.0$/, '')
    return `${yuan < 0 ? '-' : ''}¥${text}万`
  }
  return `${yuan < 0 ? '-' : ''}¥${Math.round(abs).toLocaleString('zh-CN')}`
}

function formatWanAria(yuan: number): string {
  const abs = Math.abs(yuan)
  if (abs === 0) return '0 元'
  if (abs >= 10000) {
    const wan = abs / 10000
    return `${wan.toFixed(1).replace(/\.0$/, '')} 万`
  }
  return `${Math.round(abs).toLocaleString('zh-CN')} 元`
}

function formatRangeReadout(minVal: number, maxVal: number): string {
  const min = Math.max(0, minVal)
  const max = Math.max(min, maxVal)
  if (max >= 10000) {
    const minW = (min / 10000).toFixed(1).replace(/\.0$/, '')
    const maxW = (max / 10000).toFixed(1).replace(/\.0$/, '')
    if (minW === maxW) return `¥${maxW} 万`
    return `¥${minW}–${maxW} 万`
  }
  const minI = Math.round(min)
  const maxI = Math.round(max)
  if (minI === maxI) return `¥${maxI.toLocaleString('zh-CN')}`
  return `¥${minI.toLocaleString('zh-CN')}–${maxI.toLocaleString('zh-CN')}`
}

function formatGoalRange(minVal: number, maxVal: number): string {
  const min = Math.max(0, Math.min(minVal, maxVal))
  const max = Math.max(min, maxVal)
  if (max >= 10000) {
    const minW = (min / 10000).toFixed(1).replace(/\.0$/, '')
    const maxW = (max / 10000).toFixed(1).replace(/\.0$/, '')
    if (minW === maxW) return `¥${maxW}万`
    return `¥${minW}–${maxW}万`
  }
  const minI = Math.round(min)
  const maxI = Math.round(max)
  if (minI === maxI) return `¥${maxI.toLocaleString('zh-CN')}`
  return `¥${minI.toLocaleString('zh-CN')}–${maxI.toLocaleString('zh-CN')}`
}

function getStatusInfo(
  totalMax: number,
  budgetMax: number
): { label: string; ariaText: string; dotClass: string; toneClass: string; tooltip?: string } {
  if (budgetMax <= 0) {
    return {
      label: '未设上限',
      ariaText: '未设目标上限',
      dotClass: 'bg-[var(--ae-meter-track)]',
      toneClass: 'text-zinc-500 dark:text-zinc-400'
    }
  }
  const diff = budgetMax - totalMax
  if (diff < 0) {
    const over = formatWanCompact(-diff)
    return {
      label: `超支 ${over}`,
      ariaText: `超支 ${formatWanAria(-diff)}`,
      dotClass: 'bg-[var(--ae-meter-danger)]',
      toneClass: 'text-rose-600 dark:text-rose-400',
      tooltip: `估算上限超出目标上限 ${over}`
    }
  }
  if (diff <= budgetMax * 0.08) {
    return {
      label: `贴线 ${formatWanCompact(diff)}`,
      ariaText: `贴线，余量 ${formatWanAria(diff)}`,
      dotClass: 'bg-[var(--ae-meter-warn)]',
      toneClass: 'text-amber-700 dark:text-amber-300',
      tooltip: `距目标上限余量 ${formatWanCompact(diff)}`
    }
  }
  const margin = formatWanCompact(diff)
  return {
    label: `余量 ${margin}`,
    ariaText: `余量 ${formatWanAria(diff)}`,
    dotClass: 'bg-[var(--ae-meter-fill)]',
    toneClass: 'text-[#225d4e] dark:text-[#5cb89e]',
    tooltip: `距目标上限仍有 ${margin} 缓冲空间`
  }
}

/**
 * Dual-tone precision groove budget ruler displaying sunken target band,
 * seamless 4-segment estimate fill, baseline simulation ghost capsule,
 * and haloed target cap anchor.
 */
export const BudgetRuler: React.FC<BudgetRulerProps> = ({
  totalMin,
  totalMax,
  budgetMin,
  budgetMax,
  baselineMin,
  baselineMax,
  isSimulating = false,
  summaryNotes,
  isReplanning = false
}) => {
  const reduced = useReducedMotion()
  const [grown, setGrown] = useState<boolean>(reduced)
  const [settled, setSettled] = useState<boolean>(reduced)

  useEffect(() => {
    if (reduced) {
      setGrown(true)
      setSettled(true)
      return
    }
    let raf1 = 0
    let raf2 = 0
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setGrown(true))
    })
    const timer = window.setTimeout(() => setSettled(true), 520)
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      window.clearTimeout(timer)
    }
  }, [reduced])

  const rawTotalMin = Number.isFinite(totalMin) ? totalMin : 0
  const rawTotalMax = Number.isFinite(totalMax) ? totalMax : 0
  const rawBudgetMin = Number.isFinite(budgetMin) ? budgetMin : 0
  const rawBudgetMax = Number.isFinite(budgetMax) ? budgetMax : 0
  const rawBaselineMin =
    baselineMin !== undefined && Number.isFinite(baselineMin) ? baselineMin : 0
  const rawBaselineMax =
    baselineMax !== undefined && Number.isFinite(baselineMax) ? baselineMax : 0

  const safeMin = Math.max(0, Math.min(rawTotalMin, rawTotalMax))
  const safeMax = Math.max(0, rawTotalMin, rawTotalMax)
  const hasBudget = rawBudgetMax > 0
  const safeBudgetMax = hasBudget ? rawBudgetMax : 0
  const safeBudgetMin = hasBudget ? Math.max(0, Math.min(rawBudgetMin, rawBudgetMax)) : 0

  const hasBaseline = isSimulating && baselineMin !== undefined && baselineMax !== undefined
  const safeBaseMin = hasBaseline ? Math.max(0, Math.min(rawBaselineMin, rawBaselineMax)) : 0
  const safeBaseMax = hasBaseline ? Math.max(0, rawBaselineMin, rawBaselineMax) : 0

  const animatedMin = useCountUp(safeMin, 240)
  const animatedMax = useCountUp(safeMax, 240)

  const scaleMax = Math.max(
    safeBudgetMax * 1.18,
    safeMax * 1.04,
    hasBaseline ? safeBaseMax * 1.04 : 0,
    1
  )
  const toPct = (v: number): number => Math.max(0, Math.min(100, (v / scaleMax) * 100))

  const targetLeft = hasBudget ? toPct(safeBudgetMin) : 0
  const targetWidth = hasBudget ? Math.max(0, toPct(safeBudgetMax) - targetLeft) : 0
  const budgetMaxPct = hasBudget ? toPct(safeBudgetMax) : 100
  const baseWidthPct = hasBaseline ? toPct(safeBaseMax) : 0

  // 4 seamless estimate segments (no gaps, no hatch)
  const solidEnd = hasBudget ? Math.min(safeMin, safeBudgetMax) : safeMin
  const solidWidthPct = toPct(solidEnd)

  const softStart = solidEnd
  const softEnd = hasBudget ? Math.min(safeMax, safeBudgetMax) : safeMax
  const softLeftPct = toPct(softStart)
  const softWidthPct = Math.max(0, toPct(softEnd) - softLeftPct)

  const hasOverBudget = hasBudget && safeMax > safeBudgetMax
  const overSolidStart = safeBudgetMax
  const overSolidEnd = hasOverBudget
    ? Math.max(safeBudgetMax, Math.min(safeMin, safeMax))
    : safeBudgetMax
  const overSolidLeftPct = toPct(overSolidStart)
  const overSolidWidthPct = hasOverBudget
    ? Math.max(0, toPct(overSolidEnd) - overSolidLeftPct)
    : 0

  const overSoftStart = hasOverBudget ? Math.max(safeMin, safeBudgetMax) : safeBudgetMax
  const overSoftEnd = hasOverBudget ? safeMax : safeBudgetMax
  const overSoftLeftPct = toPct(overSoftStart)
  const overSoftWidthPct = hasOverBudget
    ? Math.max(0, toPct(overSoftEnd) - overSoftLeftPct)
    : 0

  const activeSegments = [
    { key: 'solid', left: 0, width: solidWidthPct, kind: 'solid' as const },
    { key: 'soft', left: softLeftPct, width: softWidthPct, kind: 'soft' as const },
    {
      key: 'over-solid',
      left: overSolidLeftPct,
      width: overSolidWidthPct,
      kind: 'danger' as const
    },
    {
      key: 'over-soft',
      left: overSoftLeftPct,
      width: overSoftWidthPct,
      kind: 'danger-soft' as const
    }
  ].filter((s) => s.width > 0)

  const status = getStatusInfo(safeMax, safeBudgetMax)
  const hasMinAndMax = hasBudget && safeBudgetMin > 0 && safeBudgetMin < safeBudgetMax
  const isLabelsClose = hasMinAndMax && budgetMaxPct - targetLeft < 16
  const showSeparateMinLabel = hasMinAndMax && !isLabelsClose

  const maxAnchorAlign =
    budgetMaxPct > 88 ? '-translate-x-full' : budgetMaxPct < 12 ? 'translate-x-0' : '-translate-x-1/2'
  const minAnchorAlign = targetLeft < 12 ? 'translate-x-0' : '-translate-x-1/2'

  const trackTooltip = hasBudget
    ? `估算 ${formatRangeReadout(safeMin, safeMax)} · 目标 ${formatRangeReadout(safeBudgetMin, safeBudgetMax)} · 深色=已确定 浅色=浮动区间`
    : `估算 ${formatRangeReadout(safeMin, safeMax)} · 深色=已确定 浅色=浮动区间`

  const ariaLabel = hasBudget
    ? `估算 ${formatWanAria(safeMin)} 到 ${formatWanAria(safeMax)}，目标 ${formatWanAria(safeBudgetMin)} 到 ${formatWanAria(safeBudgetMax)}，${status.ariaText}${hasBaseline ? `，基线 ${formatWanAria(safeBaseMin)} 到 ${formatWanAria(safeBaseMax)}` : ''}${isSimulating ? '（当前为模拟视图）' : ''}`
    : `估算 ${formatWanAria(safeMin)} 到 ${formatWanAria(safeMax)}，未设目标预算`

  const solidTransition = reduced
    ? 'none'
    : 'left 420ms var(--ease-move), width 420ms var(--ease-move)'
  const softTransition = reduced
    ? 'none'
    : settled
      ? 'left 420ms var(--ease-move), width 420ms var(--ease-move)'
      : 'left 420ms var(--ease-move), width 420ms var(--ease-move) 80ms'

  const getSegmentClass = (kind: (typeof activeSegments)[number]['kind']): string => {
    if (kind === 'solid') return 'bg-[var(--ae-meter-fill)]'
    if (kind === 'soft') return 'bg-[var(--ae-meter-fill-soft)]'
    if (kind === 'danger') return 'bg-[var(--ae-meter-danger)]'
    return 'bg-[var(--ae-meter-danger-soft)]'
  }

  return (
    <div className="max-w-[960px]">
      {/* Row A: Readout + Semantic Dot Status + Optional Simulation Badge */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="text-[22px] font-semibold tracking-[-0.015em] tabular-nums leading-none text-zinc-900 dark:text-zinc-50">
            {formatRangeReadout(animatedMin, animatedMax)}
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium tabular-nums ${status.toneClass}`}
            title={status.tooltip}
          >
            <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full shrink-0 ${status.dotClass}`} />
            {status.label}
          </span>
          {isSimulating && (
            <span
              title="模拟视图 · 未修改数据"
              className="inline-flex items-center h-[18px] px-1.5 rounded-[5px] text-[11px] bg-black/[0.05] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300"
            >
              模拟
            </span>
          )}
        </div>

        {summaryNotes && (
          <p className="text-[12px] text-zinc-500 dark:text-zinc-400 max-w-md line-clamp-1">
            {summaryNotes}
          </p>
        )}
      </div>

      {/* Row B: 8px Dual-Tone Precision Groove */}
      <div role="img" aria-label={ariaLabel} title={trackTooltip} className="mt-[14px] select-none">
        <div
          className="relative h-2 w-full rounded-full overflow-visible bg-[var(--ae-meter-track)]"
          style={{ boxShadow: 'var(--ae-meter-groove-inset)' }}
        >
          {/* Clipped interior layer for sunken target band, 4 seamless segments, baseline ghost & sweep */}
          <div className="absolute inset-0 rounded-full overflow-hidden pointer-events-none">
            {/* Target interval sunken dark band */}
            {hasBudget && targetWidth > 0 && (
              <div
                aria-hidden="true"
                style={{ left: `${targetLeft}%`, width: `${targetWidth}%` }}
                className="absolute inset-y-0 rounded-full bg-black/[0.045] dark:bg-white/[0.05]"
              />
            )}

            {/* Estimate 4 seamless segments */}
            <div
              className={`absolute inset-0 transition-opacity duration-200 ${
                isReplanning ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {activeSegments.map((seg, idx) => {
                const isFirst = idx === 0
                const isLast = idx === activeSegments.length - 1
                const isSoft = seg.kind === 'soft' || seg.kind === 'danger-soft'
                return (
                  <div
                    key={seg.key}
                    aria-hidden="true"
                    style={{
                      left: `${seg.left}%`,
                      width: grown ? `${seg.width}%` : '0%',
                      transition: isSoft ? softTransition : solidTransition
                    }}
                    className={`absolute inset-y-0 ${getSegmentClass(seg.kind)} ${
                      isFirst ? 'rounded-l-full' : ''
                    } ${isLast ? 'rounded-r-full' : ''}`}
                  />
                )
              })}
            </div>

            {/* Baseline ghost capsule during simulation */}
            {hasBaseline && baseWidthPct > 0 && (
              <div
                aria-hidden="true"
                style={{
                  left: '0%',
                  width: `${baseWidthPct}%`,
                  transition: solidTransition
                }}
                className="absolute inset-y-0 rounded-full ring-1 ring-inset ring-[#225d4e]/35 dark:ring-[#5cb89e]/40"
              />
            )}

            {/* Single-viewport continuous animation while replanning */}
            {isReplanning && (
              <div
                aria-hidden="true"
                className="absolute inset-y-0 w-2/5 rounded-full bg-white/40 dark:bg-white/15 ae-animate-sweep"
              />
            )}
          </div>

          {/* Target upper limit anchor (sole element extending outside the groove) */}
          {hasBudget && (
            <span
              aria-hidden="true"
              style={{
                left: `${budgetMaxPct}%`,
                boxShadow: '0 0 0 2px var(--ae-meter-halo)',
                transition: reduced ? 'none' : 'left 420ms var(--ease-move)'
              }}
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[3px] h-4 rounded-full bg-zinc-800 dark:bg-zinc-100 pointer-events-none"
            />
          )}
        </div>

        {/* Row C: Collision-free target labels (zero ¥0) */}
        <div className="relative h-4 mt-2 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
          {showSeparateMinLabel && (
            <span
              style={{ left: `${targetLeft}%` }}
              className={`absolute whitespace-nowrap ${minAnchorAlign}`}
            >
              下限 {formatWanCompact(safeBudgetMin)}
            </span>
          )}
          {hasBudget && (
            <span
              style={{ left: `${budgetMaxPct}%` }}
              className={`absolute whitespace-nowrap text-zinc-700 dark:text-zinc-200 ${maxAnchorAlign}`}
            >
              {isLabelsClose
                ? `目标 ${formatGoalRange(safeBudgetMin, safeBudgetMax)}`
                : `上限 ${formatWanCompact(safeBudgetMax)}`}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
