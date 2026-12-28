import React, { useEffect, useState } from 'react'
import { useReducedMotion } from './motion'

export interface TickMeterStep {
  label: string
  done: boolean
  tone?: 'accent' | 'warn' | 'danger'
}

export interface TickMeterProps {
  steps: TickMeterStep[]
  activeIndex?: number
  size?: '2xs' | 'xs' | 'sm' | 'lg'
  /** Optional explicit pixel size override (e.g. 18 for active vertical-rail milestone nodes). */
  pxSize?: number
  /**
   * @deprecated No longer changes width; track contrast increases automatically on hover.
   */
  expandOnHover?: boolean
  /** Per-step partial completion fractions (0..1). Rendered as dual-layer arcs on lg; >0 && <1 treated as active on small sizes. */
  fractions?: number[]
  /** Continuous single-arc mode (0..1), e.g. for an 18px active stage node. */
  continuousFraction?: number
  /** Center readout rendered inside the dial (used on lg when not all steps are complete). */
  center?: React.ReactNode
  className?: string
}

const SIZE_PX: Record<NonNullable<TickMeterProps['size']>, number> = {
  '2xs': 14,
  xs: 16,
  sm: 20,
  lg: 48
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

function getFillStroke(tone: TickMeterStep['tone']): string {
  if (tone === 'warn') return 'var(--ae-meter-warn)'
  if (tone === 'danger') return 'var(--ae-meter-danger)'
  return 'var(--ae-meter-fill)'
}

function getActiveStroke(tone: TickMeterStep['tone']): string {
  if (tone === 'warn') return 'color-mix(in srgb, var(--ae-meter-warn) 55%, transparent)'
  if (tone === 'danger') return 'color-mix(in srgb, var(--ae-meter-danger) 55%, transparent)'
  return 'var(--ae-meter-active)'
}

function getDominantTone(steps: TickMeterStep[]): TickMeterStep['tone'] {
  if (steps.some((s) => s.tone === 'danger')) return 'danger'
  if (steps.some((s) => s.tone === 'warn')) return 'warn'
  return 'accent'
}

const TRACK_CLASS =
  'stroke-[var(--ae-meter-track)] group-hover/dial:stroke-[var(--ae-meter-track-hover)] group-hover:stroke-[var(--ae-meter-track-hover)]'

/**
 * Segmented arc dial representing workflow stage, completeness, or question
 * progress across AE Studio. Fixed dimensions ensure zero layout shift on hover.
 */
export const TickMeter: React.FC<TickMeterProps> = ({
  steps,
  activeIndex,
  size = 'xs',
  pxSize,
  expandOnHover: _expandOnHover,
  fractions,
  continuousFraction,
  center,
  className = ''
}) => {
  const reducedMotion = useReducedMotion()
  const isLg = size === 'lg' && pxSize === undefined
  const [mounted, setMounted] = useState<boolean>(reducedMotion || !isLg)
  const [settled, setSettled] = useState<boolean>(reducedMotion || !isLg)

  useEffect(() => {
    if (!isLg) return
    if (reducedMotion) {
      setMounted(true)
      setSettled(true)
      return
    }
    let raf1 = 0
    let raf2 = 0
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setMounted(true)
      })
    })
    const timerId = window.setTimeout(() => {
      setSettled(true)
    }, 560)
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      window.clearTimeout(timerId)
    }
  }, [isLg, reducedMotion])

  const hasContinuousOverride = continuousFraction !== undefined
  if (steps.length === 0 && !hasContinuousOverride) return null

  const count = steps.length
  const doneCount = steps.filter((s) => s.done).length
  const clampedContinuous = hasContinuousOverride ? clamp01(continuousFraction) : undefined
  const allDone = hasContinuousOverride
    ? clampedContinuous! >= 1 && (count === 0 || doneCount === count)
    : count > 0 && doneCount === count

  const summary =
    count > 0
      ? `进度 ${doneCount}/${count}：${steps
          .map((step, idx) => {
            const frac = fractions?.[idx]
            const isPartial = !step.done && typeof frac === 'number' && clamp01(frac) > 0
            const state = step.done
              ? '已完成'
              : activeIndex === idx || isPartial
                ? '进行中'
                : '未完成'
            return `${step.label}（${state}）`
          })
          .join(' · ')}`
      : `进度 ${Math.round((clampedContinuous ?? 0) * 100)}%`

  const px = pxSize ?? SIZE_PX[size]
  const dominantTone = getDominantTone(steps)
  const closedStroke = getFillStroke(dominantTone)

  const hasExplicitActive =
    activeIndex !== undefined &&
    activeIndex >= 0 &&
    activeIndex < count &&
    !steps[activeIndex].done

  const partialIndex = steps.findIndex((step, idx) => {
    const frac = fractions?.[idx]
    return !step.done && typeof frac === 'number' && clamp01(frac) > 0
  })

  const showCenterDot =
    !allDone &&
    (hasExplicitActive ||
      partialIndex !== -1 ||
      (hasContinuousOverride && clampedContinuous! > 0))

  const dotTone: TickMeterStep['tone'] = hasExplicitActive
    ? steps[activeIndex!].tone
    : partialIndex !== -1
      ? steps[partialIndex].tone
      : dominantTone

  const opacityTransition = reducedMotion ? 'none' : 'opacity 200ms ease'
  const trackTransition = reducedMotion ? 'none' : 'stroke 180ms ease'

  if (isLg) {
    const viewSize = 48
    const c = 24
    const r = 20
    const sw = 3.5
    const gv = 3
    const circumference = 2 * Math.PI * r
    const useContinuous = hasContinuousOverride || count >= 7

    const fillTransition = reducedMotion
      ? 'none'
      : settled
        ? 'stroke-dasharray 420ms var(--ease-move), stroke-opacity 200ms ease, stroke 180ms ease'
        : 'stroke-dasharray 520ms var(--ease-out-expo), stroke-opacity 240ms ease, stroke 180ms ease'

    const continuousFill =
      clampedContinuous !== undefined ? clampedContinuous : count > 0 ? doneCount / count : 0
    const renderedContinuousLen = mounted && continuousFill > 0 ? Math.max(0.01, circumference * continuousFill) : 0

    const segPeriod = count > 0 ? circumference / count : circumference
    const segLen = Math.max(1, segPeriod - gv - sw)

    return (
      <span
        role="img"
        aria-label={summary}
        title={summary}
        className={`group/dial relative inline-grid shrink-0 place-items-center ${className}`}
        style={{ width: px, height: px }}
      >
        <svg
          width={px}
          height={px}
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          aria-hidden="true"
          className="block overflow-visible"
        >
          {/* Open / in-progress segmented or continuous layer */}
          <g style={{ opacity: allDone ? 0 : 1, transition: opacityTransition }}>
            <g transform={`rotate(-90 ${c} ${c})`}>
              {useContinuous ? (
                <>
                  <circle
                    cx={c}
                    cy={c}
                    r={r}
                    fill="none"
                    strokeWidth={sw}
                    className={TRACK_CLASS}
                    style={{ transition: trackTransition }}
                  />
                  <circle
                    cx={c}
                    cy={c}
                    r={r}
                    fill="none"
                    strokeWidth={sw}
                    strokeLinecap="round"
                    strokeDasharray={`${renderedContinuousLen} ${circumference}`}
                    strokeOpacity={mounted && continuousFill > 0 ? 1 : 0}
                    style={{
                      stroke: closedStroke,
                      transition: fillTransition
                    }}
                  />
                </>
              ) : (
                steps.map((step, idx) => {
                  const offset = -(idx * segPeriod + (gv + sw) / 2)
                  const rawFrac = step.done ? 1 : clamp01(fractions?.[idx] ?? 0)
                  const renderedFillLen = mounted && rawFrac > 0 ? Math.max(0.01, segLen * rawFrac) : 0
                  const fillColor = getFillStroke(step.tone)

                  return (
                    <React.Fragment key={`${step.label}-${idx}`}>
                      <circle
                        cx={c}
                        cy={c}
                        r={r}
                        fill="none"
                        strokeWidth={sw}
                        strokeLinecap="round"
                        strokeDasharray={`${segLen} ${circumference - segLen}`}
                        strokeDashoffset={offset}
                        className={TRACK_CLASS}
                        style={{ transition: trackTransition }}
                      />
                      <circle
                        cx={c}
                        cy={c}
                        r={r}
                        fill="none"
                        strokeWidth={sw}
                        strokeLinecap="round"
                        strokeDasharray={`${renderedFillLen} ${circumference}`}
                        strokeDashoffset={offset}
                        strokeOpacity={mounted && rawFrac > 0 ? 1 : 0}
                        style={{
                          stroke: fillColor,
                          transition: fillTransition
                        }}
                      />
                    </React.Fragment>
                  )
                })
              )}
            </g>
          </g>

          {/* Completed closed ring + check mark */}
          <g style={{ opacity: allDone ? 1 : 0, transition: opacityTransition }}>
            <circle
              cx={c}
              cy={c}
              r={r}
              fill="none"
              strokeWidth={sw}
              style={{ stroke: closedStroke, transition: trackTransition }}
            />
            <path
              d="M16.5 24.5 L21.5 29.4 L31.5 19.4"
              strokeWidth={2.75}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ stroke: closedStroke, transition: trackTransition }}
            />
          </g>
        </svg>

        {center !== undefined && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-[12px] font-semibold tabular-nums text-zinc-800 dark:text-zinc-100"
            style={{ opacity: allDone ? 0 : 1, transition: opacityTransition }}
          >
            {center}
          </span>
        )}
      </span>
    )
  }

  // Small sizes (2xs=14, xs=16, sm=20, or custom pxSize)
  const viewSize = 20
  const c = 10
  const r = 7.5
  const sw = 2
  const gv = 2.0
  const circumference = 2 * Math.PI * r
  const useContinuous = hasContinuousOverride || count >= 7

  const segTransition = reducedMotion
    ? 'none'
    : 'stroke 180ms ease, stroke-dasharray 420ms var(--ease-move), stroke-opacity 200ms ease'

  const continuousFill =
    clampedContinuous !== undefined ? clampedContinuous : count > 0 ? doneCount / count : 0
  const segPeriod = count > 0 ? circumference / count : circumference
  const segLen = Math.max(0.5, segPeriod - gv - sw)

  return (
    <span
      role="img"
      aria-label={summary}
      title={summary}
      className={`group/dial relative inline-grid shrink-0 place-items-center ${className}`}
      style={{ width: px, height: px }}
    >
      <svg
        width={px}
        height={px}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        aria-hidden="true"
        className="block overflow-visible"
      >
        {/* Segmented or continuous open state */}
        <g style={{ opacity: allDone ? 0 : 1, transition: opacityTransition }}>
          <g transform={`rotate(-90 ${c} ${c})`}>
            {useContinuous ? (
              <>
                <circle
                  cx={c}
                  cy={c}
                  r={r}
                  fill="none"
                  strokeWidth={sw}
                  className={TRACK_CLASS}
                  style={{ transition: trackTransition }}
                />
                <circle
                  cx={c}
                  cy={c}
                  r={r}
                  fill="none"
                  strokeWidth={sw}
                  strokeLinecap="round"
                  strokeDasharray={`${continuousFill > 0 ? Math.max(0.01, circumference * continuousFill) : 0} ${circumference}`}
                  strokeOpacity={continuousFill > 0 ? 1 : 0}
                  style={{ stroke: closedStroke, transition: segTransition }}
                />
              </>
            ) : (
              steps.map((step, idx) => {
                const stepFrac = fractions?.[idx]
                const isPartial =
                  !step.done && typeof stepFrac === 'number' && clamp01(stepFrac) > 0
                const isActive = !step.done && (activeIndex === idx || isPartial)
                const offset = -(idx * segPeriod + (gv + sw) / 2)

                const isTodo = !step.done && !isActive
                const strokeColor = step.done
                  ? getFillStroke(step.tone)
                  : isActive
                    ? getActiveStroke(step.tone)
                    : undefined

                return (
                  <circle
                    key={`${step.label}-${idx}`}
                    cx={c}
                    cy={c}
                    r={r}
                    fill="none"
                    strokeWidth={sw}
                    strokeLinecap="round"
                    strokeDasharray={`${segLen} ${circumference - segLen}`}
                    strokeDashoffset={offset}
                    className={isTodo ? TRACK_CLASS : undefined}
                    style={{
                      ...(strokeColor ? { stroke: strokeColor } : undefined),
                      transition: segTransition
                    }}
                  />
                )
              })
            )}
          </g>

          {showCenterDot && (
            <circle
              cx={c}
              cy={c}
              r={1.6}
              style={{ fill: getFillStroke(dotTone) }}
            />
          )}
        </g>

        {/* Completed closed ring + micro check mark */}
        <g style={{ opacity: allDone ? 1 : 0, transition: opacityTransition }}>
          <circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            strokeWidth={sw}
            style={{ stroke: closedStroke, transition: trackTransition }}
          />
          <path
            d="M6.9 10.2 L9 12.3 L13.2 8.1"
            strokeWidth={1.75}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ stroke: closedStroke, transition: trackTransition }}
          />
        </g>
      </svg>
    </span>
  )
}

export const ProgressDial = TickMeter
