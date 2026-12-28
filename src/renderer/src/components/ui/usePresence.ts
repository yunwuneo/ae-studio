import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from './motion'

/**
 * Keeps an overlay/drawer/popover mounted long enough to play its exit transition,
 * then unmounts cleanly. Automatically short-circuits under reduced-motion.
 */
export function usePresence(open: boolean, exitMs = 190): { mounted: boolean; visible: boolean } {
  const reduced = useReducedMotion()
  const [mounted, setMounted] = useState(open)
  const [visible, setVisible] = useState(open && reduced)
  const mountedRef = useRef(open)
  mountedRef.current = mounted

  useEffect(() => {
    if (open) {
      setMounted(true)
      if (reduced) {
        setVisible(true)
        return
      }
      let raf2 = 0
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setVisible(true))
      })
      return () => {
        cancelAnimationFrame(raf1)
        cancelAnimationFrame(raf2)
      }
    }

    setVisible(false)
    if (!mountedRef.current) {
      return
    }
    if (reduced) {
      setMounted(false)
      return
    }
    const timer = window.setTimeout(() => setMounted(false), exitMs)
    return () => window.clearTimeout(timer)
  }, [open, exitMs, reduced])

  return { mounted, visible }
}
