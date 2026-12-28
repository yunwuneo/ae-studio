import React, { useCallback, useLayoutEffect, useRef, useState } from 'react'

export interface SegmentedOption<T extends string> {
  value: T
  label: React.ReactNode
  count?: number | string
  countTone?: 'default' | 'danger' | 'accent'
  icon?: React.ReactNode
  dotClass?: string
  hasDot?: boolean
  title?: string
  disabled?: boolean
}

interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>
  value: T
  onChange: (value: T) => void
  size?: 'xs' | 'sm'
  fullWidth?: boolean
  semantics?: 'tabs' | 'radio'
  ariaLabel?: string
  hideCountsBelowXl?: boolean
  className?: string
}

/**
 * Tactile macOS-grade segmented control with a dynamically measured,
 * spring-gliding active thumb pill and roving-tabindex arrow navigation.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  fullWidth = false,
  semantics = 'tabs',
  ariaLabel,
  hideCountsBelowXl = false,
  className = ''
}: SegmentedControlProps<T>): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false
  })
  const hasMeasuredOnce = useRef(false)

  const measure = useCallback(() => {
    const container = containerRef.current
    const activeBtn = itemRefs.current[value]
    if (!container || !activeBtn) return
    const left = activeBtn.offsetLeft
    const width = activeBtn.offsetWidth
    if (width <= 0) return
    setThumb((prev) => {
      if (prev.left === left && prev.width === width && prev.ready) return prev
      return { left, width, ready: true }
    })
  }, [value])

  useLayoutEffect(() => {
    measure()
    // Enable smooth transition only after initial geometric paint
    const raf = requestAnimationFrame(() => {
      hasMeasuredOnce.current = true
    })
    return () => cancelAnimationFrame(raf)
  }, [measure, options.length])

  const optionsKey = options
    .map((o) => `${o.value}:${String(o.count ?? '')}:${Boolean(o.disabled)}`)
    .join('|')

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(container)
    for (const key of Object.keys(itemRefs.current)) {
      const btn = itemRefs.current[key]
      if (btn) ro.observe(btn)
    }
    return () => ro.disconnect()
  }, [measure, optionsKey])

  const enabledOptions = options.filter((opt) => !opt.disabled)
  const activeIsEnabled = enabledOptions.some((opt) => opt.value === value)
  const tabbableValue = activeIsEnabled ? value : enabledOptions[0]?.value

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentValue: T): void => {
    if (enabledOptions.length === 0) return
    const currentIndex = enabledOptions.findIndex((opt) => opt.value === currentValue)
    if (currentIndex < 0) return

    let nextIndex = -1
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % enabledOptions.length
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + enabledOptions.length) % enabledOptions.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = enabledOptions.length - 1
    } else {
      return
    }

    event.preventDefault()
    const nextOption = enabledOptions[nextIndex]
    if (!nextOption) return
    onChange(nextOption.value)
    itemRefs.current[nextOption.value]?.focus()
  }

  const padCls =
    size === 'xs'
      ? 'px-2 py-0.5 text-[11px] rounded-[5px]'
      : 'px-2.5 py-1 text-[12px] rounded-md'

  const thumbRadius = size === 'xs' ? 'rounded-[5px]' : 'rounded-md'
  const isRadio = semantics === 'radio'

  return (
    <div
      ref={containerRef}
      role={isRadio ? 'radiogroup' : 'tablist'}
      aria-label={ariaLabel}
      className={`relative inline-flex items-center p-0.5 rounded-lg bg-black/[0.048] dark:bg-white/[0.06] ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {/* Spring-gliding surface thumb */}
      {thumb.ready && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(${thumb.left}px, 0, 0)`,
            width: `${thumb.width}px`,
            transition: hasMeasuredOnce.current
              ? 'transform var(--dur-move) var(--ease-move), width var(--dur-move) var(--ease-move)'
              : 'none'
          }}
          className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0 ${thumbRadius} bg-white dark:bg-[#24262D] border border-black/[0.055] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28)]`}
        />
      )}

      {options.map((opt) => {
        const active = opt.value === value
        const isTabbable = !opt.disabled && opt.value === tabbableValue
        return (
          <button
            key={opt.value}
            ref={(el) => {
              itemRefs.current[opt.value] = el
            }}
            type="button"
            role={isRadio ? 'radio' : 'tab'}
            aria-selected={isRadio ? undefined : active}
            aria-checked={isRadio ? active : undefined}
            tabIndex={isTabbable ? 0 : -1}
            disabled={opt.disabled}
            title={opt.title}
            onClick={() => {
              if (!opt.disabled) onChange(opt.value)
            }}
            onKeyDown={(e) => handleKeyDown(e, opt.value)}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap select-none transition-colors duration-150 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none ${padCls} ${
              fullWidth ? 'flex-1' : ''
            } ${
              active
                ? 'text-zinc-900 dark:text-zinc-50 font-medium'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            {opt.dotClass && (
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClass}`} />
            )}
            {opt.icon && (
              <span
                className={`shrink-0 transition-opacity duration-150 ${
                  active ? 'opacity-100' : 'opacity-75'
                }`}
              >
                {opt.icon}
              </span>
            )}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`${hideCountsBelowXl ? 'hidden xl:inline ' : ''}text-[11px] tabular-nums transition-opacity duration-150 ${
                  opt.countTone === 'danger'
                    ? 'text-rose-600 dark:text-rose-400 font-medium'
                    : opt.countTone === 'accent'
                      ? 'text-[#225d4e] dark:text-emerald-400 font-medium'
                      : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {opt.count}
              </span>
            )}
            {opt.hasDot && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400 shrink-0" />
            )}
          </button>
        )
      })}
    </div>
  )
}
