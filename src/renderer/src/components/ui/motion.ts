import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type React from 'react'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'summary',
  '[tabindex]:not([tabindex="-1"])'
].join(', ')

function getInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

/**
 * Subscribes to the OS / browser `(prefers-reduced-motion: reduce)` preference.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(getInitialReducedMotion)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const mql = window.matchMedia(REDUCED_MOTION_QUERY)
    setReduced(mql.matches)

    const onChange = (event: MediaQueryListEvent): void => {
      setReduced(event.matches)
    }
    mql.addEventListener('change', onChange)
    return () => {
      mql.removeEventListener('change', onChange)
    }
  }, [])

  return reduced
}

/**
 * Smoothly interpolates a numeric readout using requestAnimationFrame.
 * Returns `target` immediately when reduced-motion is enabled.
 */
export function useCountUp(target: number, durationMs = 240): number {
  const reduced = useReducedMotion()
  const [value, setValue] = useState<number>(target)
  const currentRef = useRef<number>(target)

  useEffect(() => {
    if (reduced || !Number.isFinite(target) || durationMs <= 0) {
      currentRef.current = target
      setValue(target)
      return
    }

    const from = Number.isFinite(currentRef.current) ? currentRef.current : target
    if (from === target) {
      setValue(target)
      return
    }

    const startTime = performance.now()
    let rafId = 0

    const tick = (now: number): void => {
      const elapsed = now - startTime
      const progress = Math.min(1, Math.max(0, elapsed / durationMs))
      // Smooth exponential ease-out matching --ease-out-expo
      const eased = progress >= 1 ? 1 : 1 - Math.pow(2, -10 * progress)
      const next = from + (target - from) * eased
      currentRef.current = next
      setValue(next)

      if (progress < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        currentRef.current = target
        setValue(target)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
    }
  }, [target, durationMs, reduced])

  return reduced ? target : value
}

export interface StickToBottomResult {
  isAtBottom: boolean
  scrollToBottom: (behavior?: ScrollBehavior) => void
}

/**
 * Tracks whether a scrollable container is near the bottom and only auto-scrolls
 * when `deps` change if the user is already following the tail.
 */
export function useStickToBottom(
  containerRef: React.RefObject<HTMLElement | null>,
  deps: readonly unknown[],
  thresholdPx = 80
): StickToBottomResult {
  const reduced = useReducedMotion()
  const [isAtBottom, setIsAtBottom] = useState(true)
  const isAtBottomRef = useRef(true)
  const attachedElRef = useRef<HTMLElement | null>(null)
  const handleScrollRef = useRef<(() => void) | null>(null)
  const thresholdRef = useRef(thresholdPx)
  thresholdRef.current = thresholdPx

  const syncListener = useCallback((): void => {
    const el = containerRef.current
    if (el === attachedElRef.current) return

    const prevEl = attachedElRef.current
    if (prevEl && handleScrollRef.current) {
      prevEl.removeEventListener('scroll', handleScrollRef.current)
    }
    attachedElRef.current = el
    handleScrollRef.current = null

    if (!el) {
      isAtBottomRef.current = true
      setIsAtBottom(true)
      return
    }

    const update = (): void => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight
      const atBottom = distance <= thresholdRef.current
      isAtBottomRef.current = atBottom
      setIsAtBottom((prev) => (prev === atBottom ? prev : atBottom))
    }

    handleScrollRef.current = update
    el.addEventListener('scroll', update, { passive: true })
    if (isAtBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'auto' })
    }
    update()
  }, [containerRef])

  useLayoutEffect(() => {
    syncListener()
  })

  useEffect(() => {
    return () => {
      const prevEl = attachedElRef.current
      if (prevEl && handleScrollRef.current) {
        prevEl.removeEventListener('scroll', handleScrollRef.current)
      }
      attachedElRef.current = null
      handleScrollRef.current = null
    }
  }, [containerRef])

  useEffect(() => {
    syncListener()
    handleScrollRef.current?.()
  }, [syncListener, thresholdPx])

  useEffect(() => {
    syncListener()
    if (!isAtBottomRef.current) return
    const el = containerRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'auto' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  const scrollToBottom = useCallback(
    (behavior?: ScrollBehavior): void => {
      const el = containerRef.current
      if (!el) return
      isAtBottomRef.current = true
      setIsAtBottom(true)
      const resolvedBehavior: ScrollBehavior = reduced ? 'auto' : (behavior ?? 'smooth')
      el.scrollTo({ top: el.scrollHeight, behavior: resolvedBehavior })
    },
    [containerRef, reduced]
  )

  return { isAtBottom, scrollToBottom }
}

/**
 * Returns `true` only after `value` transitions from `false` -> `true` while mounted.
 * If the component mounts with `value === true`, this returns `false` so completion
 * animations do not replay every time a collapsed section remounts.
 */
export function useBecameTrue(value: boolean): boolean {
  const prevRef = useRef<boolean>(value)
  const [latched, setLatched] = useState(false)

  useLayoutEffect(() => {
    const prev = prevRef.current
    prevRef.current = value
    if (!prev && value) {
      setLatched(true)
    } else if (!value) {
      setLatched(false)
    }
  }, [value])

  return value && latched
}

export interface UseFocusTrapOptions {
  initialFocusSelector?: string
  restoreFocus?: boolean
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.getClientRects().length === 0) return false
    if (el.closest('[inert]') || el.getAttribute('aria-hidden') === 'true') return false
    const style = window.getComputedStyle(el)
    return style.visibility !== 'hidden' && style.display !== 'none'
  })
}

/**
 * Traps keyboard Tab / Shift+Tab focus within `containerRef` while `active` is true,
 * moves initial focus on activation, and restores focus to the previous element on close.
 */
export function useFocusTrap(
  containerRef: React.RefObject<HTMLElement | null>,
  active: boolean,
  options?: UseFocusTrapOptions
): void {
  const initialFocusSelector = options?.initialFocusSelector
  const restoreFocus = options?.restoreFocus ?? true
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!active) return

    const activeEl = document.activeElement
    previousFocusRef.current = activeEl instanceof HTMLElement ? activeEl : null

    let cancelled = false
    const rafId = requestAnimationFrame(() => {
      if (cancelled) return
      const container = containerRef.current
      if (!container) return

      let target: HTMLElement | null = null
      if (initialFocusSelector) {
        const candidate = container.querySelector<HTMLElement>(initialFocusSelector)
        if (candidate && candidate.getClientRects().length > 0 && !candidate.closest('[inert]')) {
          target = candidate
        }
      }

      if (!target) {
        const autofocus = container.querySelector<HTMLElement>('[data-autofocus]')
        if (autofocus && autofocus.getClientRects().length > 0 && !autofocus.closest('[inert]')) {
          target = autofocus
        }
      }

      if (!target) {
        const focusable = getFocusableElements(container)
        target = focusable[0] ?? container
      }

      if (target && !container.contains(document.activeElement)) {
        target.focus({ preventScroll: true })
      }
    })

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Tab' || event.defaultPrevented) return
      const container = containerRef.current
      if (!container) return

      // Yield to a nested dialog/overlay opened on top of this container
      const currentActive = document.activeElement
      if (currentActive instanceof Node && !container.contains(currentActive)) {
        const nestedOverlay =
          currentActive instanceof Element
            ? currentActive.closest('[data-modal-overlay], [data-library-overlay]')
            : null
        if (nestedOverlay && !container.contains(nestedOverlay)) {
          return
        }
      }

      const focusable = getFocusableElements(container)
      if (focusable.length === 0) {
        event.preventDefault()
        container.focus({ preventScroll: true })
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const inside = currentActive instanceof Node && container.contains(currentActive)

      if (event.shiftKey) {
        if (!inside || currentActive === first || currentActive === container) {
          event.preventDefault()
          last.focus({ preventScroll: true })
        }
      } else {
        if (!inside || currentActive === last) {
          event.preventDefault()
          first.focus({ preventScroll: true })
        }
      }
    }

    document.addEventListener('keydown', onKeyDown)

    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      document.removeEventListener('keydown', onKeyDown)

      if (restoreFocus) {
        const previous = previousFocusRef.current
        previousFocusRef.current = null
        if (previous && previous.isConnected) {
          previous.focus({ preventScroll: true })
        }
      } else {
        previousFocusRef.current = null
      }
    }
  }, [active, containerRef, initialFocusSelector, restoreFocus])
}
