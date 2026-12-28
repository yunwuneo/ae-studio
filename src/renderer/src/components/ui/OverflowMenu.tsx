import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal } from 'lucide-react'
import { usePresence } from './usePresence'

export interface OverflowMenuItem {
  id: string
  label: string
  confirmLabel?: string
  icon?: React.ReactNode
  disabled?: boolean
  danger?: boolean
  dividerBefore?: boolean
  onSelect: () => void
}

interface OverflowMenuProps {
  items: OverflowMenuItem[]
  align?: 'left' | 'right'
  label?: string
  triggerClassName?: string
  triggerIcon?: React.ReactNode
}

interface MenuCoords {
  top: number
  left: number
  placement: 'bottom' | 'top'
}

const VIEWPORT_MARGIN = 8
const MENU_OFFSET = 6
const CONFIRM_RESET_MS = 3000

export const OverflowMenu: React.FC<OverflowMenuProps> = ({
  items,
  align = 'right',
  label = '更多操作',
  triggerClassName,
  triggerIcon
}) => {
  const [open, setOpen] = useState(false)
  const [focusIdx, setFocusIdx] = useState(-1)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [coords, setCoords] = useState<MenuCoords | null>(null)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const confirmTimerRef = useRef<number | null>(null)
  const pendingFocusEdgeRef = useRef<'first' | 'last' | null>(null)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const focusIdxRef = useRef(focusIdx)
  focusIdxRef.current = focusIdx
  const enabledIndicesRef = useRef<number[]>([])
  enabledIndicesRef.current = items
    .map((item, idx) => (!item.disabled ? idx : -1))
    .filter((idx) => idx >= 0)

  const { mounted, visible } = usePresence(open, 140)

  const clearConfirmTimer = useCallback((): void => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
  }, [])

  const closeMenu = useCallback(
    (restoreFocus = false): void => {
      setOpen(false)
      setConfirmingId(null)
      clearConfirmTimer()
      if (restoreFocus && triggerRef.current?.isConnected) {
        triggerRef.current.focus({ preventScroll: true })
      }
    },
    [clearConfirmTimer]
  )

  const updatePosition = useCallback((): void => {
    const trigger = triggerRef.current
    const menu = menuRef.current
    if (!trigger) return

    const triggerRect = trigger.getBoundingClientRect()
    const menuWidth = menu?.offsetWidth || 184
    const menuHeight = menu?.offsetHeight || Math.min(itemsRef.current.length * 34 + 12, 320)

    const spaceBelow = window.innerHeight - triggerRect.bottom - VIEWPORT_MARGIN
    const spaceAbove = triggerRect.top - VIEWPORT_MARGIN
    const placement: 'bottom' | 'top' =
      spaceBelow < menuHeight + MENU_OFFSET && spaceAbove > spaceBelow ? 'top' : 'bottom'

    const rawTop =
      placement === 'top'
        ? triggerRect.top - menuHeight - MENU_OFFSET
        : triggerRect.bottom + MENU_OFFSET
    const top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rawTop, window.innerHeight - menuHeight - VIEWPORT_MARGIN)
    )

    const rawLeft = align === 'right' ? triggerRect.right - menuWidth : triggerRect.left
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rawLeft, window.innerWidth - menuWidth - VIEWPORT_MARGIN)
    )

    setCoords((prev) => {
      if (prev && prev.top === top && prev.left === left && prev.placement === placement) {
        return prev
      }
      return { top, left, placement }
    })
  }, [align])

  useLayoutEffect(() => {
    if (!mounted) {
      setCoords(null)
      return
    }
    updatePosition()
  }, [mounted, confirmingId, items, updatePosition])

  useEffect(() => {
    if (!open || !coords || !pendingFocusEdgeRef.current) return
    const firstEnabled = items.findIndex((item) => !item.disabled)
    if (firstEnabled < 0) {
      pendingFocusEdgeRef.current = null
      return
    }
    const lastEnabled = items.reduce((acc, item, idx) => (!item.disabled ? idx : acc), -1)
    const targetIdx = pendingFocusEdgeRef.current === 'last' ? lastEnabled : firstEnabled
    pendingFocusEdgeRef.current = null
    const rafId = requestAnimationFrame(() => {
      setFocusIdx(targetIdx)
      itemRefs.current[targetIdx]?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(rafId)
  }, [open, coords, items])

  useEffect(() => {
    if (!open) {
      setFocusIdx(-1)
      setConfirmingId(null)
      clearConfirmTimer()
      return
    }

    const onPointerDown = (e: MouseEvent): void => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      closeMenu(false)
    }

    const onResize = (): void => {
      updatePosition()
    }

    const onScroll = (e: Event): void => {
      const target = e.target
      if (target instanceof Node && menuRef.current?.contains(target)) {
        return
      }
      closeMenu(false)
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.isComposing) return
      const enabledIndices = enabledIndicesRef.current
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closeMenu(true)
      } else if (e.key === 'Tab') {
        closeMenu(false)
      } else if (
        (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') &&
        enabledIndices.length > 0
      ) {
        e.preventDefault()
        let nextIdx: number
        if (e.key === 'Home') {
          nextIdx = enabledIndices[0]
        } else if (e.key === 'End') {
          nextIdx = enabledIndices[enabledIndices.length - 1]
        } else {
          const activeItemIdx = itemRefs.current.findIndex((el) => el === document.activeElement)
          const currentIdx = activeItemIdx >= 0 ? activeItemIdx : focusIdxRef.current
          const pos = enabledIndices.indexOf(currentIdx)
          if (e.key === 'ArrowDown') {
            nextIdx = enabledIndices[(pos + 1) % enabledIndices.length]
          } else {
            nextIdx =
              enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length]
          }
        }
        setFocusIdx(nextIdx)
        itemRefs.current[nextIdx]?.focus({ preventScroll: true })
      }
    }

    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, closeMenu, updatePosition, clearConfirmTimer])

  useEffect(() => clearConfirmTimer, [clearConfirmTimer])

  if (items.length === 0) return null

  const placement = coords?.placement ?? 'bottom'
  const originClass =
    placement === 'top'
      ? align === 'right'
        ? 'origin-bottom-right'
        : 'origin-bottom-left'
      : align === 'right'
        ? 'origin-top-right'
        : 'origin-top-left'

  const hiddenTransform = placement === 'top' ? 'translate-y-1' : '-translate-y-1'

  return (
    <div className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        title={label}
        onClick={(e) => {
          e.stopPropagation()
          if (open) {
            closeMenu(false)
          } else {
            pendingFocusEdgeRef.current = e.detail === 0 ? 'first' : null
            setOpen(true)
          }
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || open) {
            e.stopPropagation()
          }
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            pendingFocusEdgeRef.current = e.key === 'ArrowUp' ? 'last' : 'first'
            setOpen(true)
          }
        }}
        className={
          triggerClassName ||
          `ae-press w-7 h-7 rounded-md flex items-center justify-center ${
            open
              ? 'bg-black/[0.07] dark:bg-white/[0.11] text-zinc-900 dark:text-zinc-100'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
          }`
        }
      >
        {triggerIcon || <MoreHorizontal className="w-4 h-4" />}
      </button>

      {mounted &&
        createPortal(
          <div
            ref={menuRef}
            data-overflow-menu={open ? '' : undefined}
            role="menu"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            style={{
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              visibility: coords ? 'visible' : 'hidden',
              transition: 'transform 160ms var(--ease-sheet), opacity 130ms ease'
            }}
            className={`ae-popover fixed z-[70] min-w-[184px] max-w-[min(320px,calc(100vw-16px))] p-1 ${originClass} ${
              visible
                ? 'opacity-100 scale-100 translate-y-0'
                : `opacity-0 scale-[0.96] ${hiddenTransform} pointer-events-none`
            }`}
          >
            {items.map((item, idx) => {
              const focused = idx === focusIdx
              const isConfirming = confirmingId === item.id && Boolean(item.confirmLabel)
              const displayLabel = isConfirming ? item.confirmLabel : item.label

              return (
                <React.Fragment key={item.id}>
                  {item.dividerBefore && (
                    <div className="mx-2 my-1 h-px bg-[var(--ae-sheet-hairline)]" />
                  )}
                  <button
                    ref={(el) => {
                      itemRefs.current[idx] = el
                    }}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onMouseEnter={() => setFocusIdx(idx)}
                    onFocus={() => setFocusIdx(idx)}
                    onClick={() => {
                      if (item.disabled) return
                      if (item.confirmLabel && confirmingId !== item.id) {
                        clearConfirmTimer()
                        setConfirmingId(item.id)
                        confirmTimerRef.current = window.setTimeout(() => {
                          setConfirmingId((cur) => (cur === item.id ? null : cur))
                          confirmTimerRef.current = null
                        }, CONFIRM_RESET_MS)
                        return
                      }
                      closeMenu(true)
                      item.onSelect()
                    }}
                    className={`ae-press w-full h-7 px-2 rounded-[7px] text-left text-[13px] flex items-center gap-2 outline-none disabled:opacity-40 transition-colors ${
                      isConfirming
                        ? 'text-rose-700 dark:text-rose-300 bg-rose-500/[0.12] ring-1 ring-inset ring-rose-500/45 font-medium'
                        : item.danger
                          ? focused
                            ? 'text-rose-600 dark:text-rose-400 bg-rose-500/[0.09]'
                            : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/[0.09]'
                          : focused
                            ? 'text-zinc-900 dark:text-zinc-50 bg-black/[0.05] dark:bg-white/[0.08]'
                            : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    {item.icon && (
                      <span
                        className={`shrink-0 transition-opacity ${
                          isConfirming || focused ? 'opacity-100' : 'opacity-70'
                        }`}
                      >
                        {item.icon}
                      </span>
                    )}
                    <span className="truncate">{displayLabel}</span>
                  </button>
                </React.Fragment>
              )
            })}
          </div>,
          document.body
        )}
    </div>
  )
}
