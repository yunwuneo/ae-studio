import React, { useCallback, useLayoutEffect, useRef, useState } from 'react'

export interface UnderlineTabOption<T extends string> {
  value: T
  label: React.ReactNode
  badge?: React.ReactNode
  disabled?: boolean
}

interface UnderlineTabsProps<T extends string> {
  options: Array<UnderlineTabOption<T>>
  value: T
  onChange: (value: T) => void
  orientation?: 'horizontal' | 'vertical'
  className?: string
  ariaLabel?: string
}

/**
 * Editorial hairline tabs with a continuously gliding 2px deep pine green ink indicator
 * and roving-tabindex keyboard navigation. Supports horizontal and vertical layouts.
 */
export function UnderlineTabs<T extends string>({
  options,
  value,
  onChange,
  orientation = 'horizontal',
  className = '',
  ariaLabel
}: UnderlineTabsProps<T>): React.ReactElement {
  const isVertical = orientation === 'vertical'
  const containerRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [bar, setBar] = useState<{ offset: number; size: number; ready: boolean }>({
    offset: 0,
    size: 0,
    ready: false
  })
  const hasMeasuredOnce = useRef(false)

  const measure = useCallback(() => {
    const activeBtn = itemRefs.current[value]
    if (!activeBtn) return
    const offset = isVertical ? activeBtn.offsetTop : activeBtn.offsetLeft
    const size = isVertical ? activeBtn.offsetHeight : activeBtn.offsetWidth
    if (size <= 0) return
    setBar((prev) => {
      if (prev.offset === offset && prev.size === size && prev.ready) return prev
      return { offset, size, ready: true }
    })
  }, [value, isVertical])

  useLayoutEffect(() => {
    measure()
    const raf = requestAnimationFrame(() => {
      hasMeasuredOnce.current = true
    })
    return () => cancelAnimationFrame(raf)
  }, [measure, options.length])

  const optionsKey = options
    .map(
      (o) =>
        `${o.value}:${typeof o.label === 'string' || typeof o.label === 'number' ? o.label : ''}:${typeof o.badge === 'string' || typeof o.badge === 'number' ? o.badge : o.badge !== undefined ? '1' : ''}:${Boolean(o.disabled)}`
    )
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

    const nextKey = isVertical ? 'ArrowDown' : 'ArrowRight'
    const prevKey = isVertical ? 'ArrowUp' : 'ArrowLeft'

    let nextIndex = -1
    if (event.key === nextKey) {
      nextIndex = (currentIndex + 1) % enabledOptions.length
    } else if (event.key === prevKey) {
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

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-orientation={orientation}
      aria-label={ariaLabel}
      className={
        isVertical
          ? `relative flex flex-col gap-0.5 border-l border-black/[0.07] dark:border-white/[0.08] text-[12.5px] ${className}`
          : `relative flex items-center gap-5 border-b border-black/[0.07] dark:border-white/[0.08] text-[12.5px] ${className}`
      }
    >
      {options.map((tab) => {
        const active = tab.value === value
        const isTabbable = !tab.disabled && tab.value === tabbableValue
        return (
          <button
            key={tab.value}
            ref={(el) => {
              itemRefs.current[tab.value] = el
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={isTabbable ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => {
              if (!tab.disabled) onChange(tab.value)
            }}
            onKeyDown={(e) => handleKeyDown(e, tab.value)}
            className={`${
              isVertical ? 'pl-3 pr-2 py-1.5 text-left justify-between' : 'pb-2.5'
            } inline-flex items-center gap-1.5 whitespace-nowrap select-none transition-colors duration-150 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none ${
              active
                ? 'text-zinc-900 dark:text-zinc-100 font-medium'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <span className="truncate">{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                {tab.badge}
              </span>
            )}
          </button>
        )
      })}

      {bar.ready && (
        <span
          aria-hidden="true"
          style={
            isVertical
              ? {
                  transform: `translate3d(0, ${bar.offset}px, 0)`,
                  height: `${bar.size}px`,
                  transition: hasMeasuredOnce.current
                    ? 'transform var(--dur-move) var(--ease-move), height var(--dur-move) var(--ease-move)'
                    : 'none'
                }
              : {
                  transform: `translate3d(${bar.offset}px, 0, 0)`,
                  width: `${bar.size}px`,
                  transition: hasMeasuredOnce.current
                    ? 'transform 260ms var(--ease-move), width 260ms var(--ease-move)'
                    : 'none'
                }
          }
          className={
            isVertical
              ? 'pointer-events-none absolute -left-px top-0 w-[2px] rounded-full bg-[#225d4e] dark:bg-emerald-400'
              : 'pointer-events-none absolute -bottom-px left-0 h-[2px] rounded-full bg-[#225d4e] dark:bg-emerald-400'
          }
        />
      )}
    </div>
  )
}
