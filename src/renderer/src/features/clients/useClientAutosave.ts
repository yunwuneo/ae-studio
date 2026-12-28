import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientProfile } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error'

/**
 * Reliable debounced & immediate autosave hook for the full-page client editor.
 * Preserves server-side mutations (e.g. AI brandAnalysis updates) without stomping
 * user's unsaved form fields, and flushes pending edits before unmount.
 */
export function useClientAutosave(client: ClientProfile) {
  const saveClient = useWorkspaceStore((s) => s.saveClient)
  const [draft, setDraft] = useState<ClientProfile>(() => structuredClone(client))
  const [status, setStatus] = useState<SaveState>('saved')
  const draftRef = useRef<ClientProfile>(draft)
  const dirtyRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const savingRef = useRef<Promise<boolean> | null>(null)
  const saveSeqRef = useRef(0)
  const latestSavedAtRef = useRef(client.updatedAt)

  // Sync external updates (e.g. AI analysis completed) into draft cleanly
  useEffect(() => {
    if (client.id !== draftRef.current.id) {
      const next = structuredClone(client)
      draftRef.current = next
      dirtyRef.current = false
      latestSavedAtRef.current = client.updatedAt
      setDraft(next)
      setStatus('saved')
      return
    }
    if (client.updatedAt !== latestSavedAtRef.current) {
      latestSavedAtRef.current = client.updatedAt
      if (!dirtyRef.current) {
        const next = structuredClone(client)
        draftRef.current = next
        setDraft(next)
        setStatus('saved')
      } else if (client.brandAnalysis !== draftRef.current.brandAnalysis) {
        // Merge newly generated brandAnalysis while keeping local form edits intact
        const merged = { ...draftRef.current, brandAnalysis: client.brandAnalysis }
        draftRef.current = merged
        setDraft(merged)
      }
    }
  }, [client])

  const commitNow = useCallback(
    async (payload?: ClientProfile, notifyToast = false): Promise<boolean> => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      const target = payload ?? draftRef.current
      const seq = ++saveSeqRef.current
      setStatus('saving')
      const promise = saveClient(target, { silent: !notifyToast })
        .then((saved) => {
          if (seq < saveSeqRef.current) return true
          latestSavedAtRef.current = saved.updatedAt
          // If no newer local edits happened while saving, sync hydrated server data (e.g. localAssetUrl)
          if (draftRef.current === target) {
            dirtyRef.current = false
            draftRef.current = structuredClone(saved)
            setDraft(draftRef.current)
            setStatus('saved')
          } else {
            setStatus('dirty')
          }
          return true
        })
        .catch(() => {
          if (seq === saveSeqRef.current) setStatus('error')
          return false
        })
        .finally(() => {
          if (savingRef.current === promise) savingRef.current = null
        })
      savingRef.current = promise
      return promise
    },
    [saveClient]
  )

  const update = useCallback(
    (
      updater: Partial<ClientProfile> | ((prev: ClientProfile) => ClientProfile),
      immediate = false
    ) => {
      const next =
        typeof updater === 'function'
          ? updater(draftRef.current)
          : { ...draftRef.current, ...updater }
      draftRef.current = next
      dirtyRef.current = true
      setDraft(next)

      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }

      if (immediate) {
        void commitNow(next, false)
      } else {
        setStatus('dirty')
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null
          void commitNow(draftRef.current, false)
        }, 650)
      }
    },
    [commitNow]
  )

  const flush = useCallback(
    async (notifyToast = false): Promise<boolean> => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (dirtyRef.current) {
        return commitNow(draftRef.current, notifyToast)
      }
      if (savingRef.current) {
        return savingRef.current
      }
      if (notifyToast) {
        useWorkspaceStore.getState().notify(`客户「${draftRef.current.name}」已是最新`, 'info')
      }
      return true
    },
    [commitNow]
  )

  // Flush pending edits on unmount so switching pages never loses changes
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (dirtyRef.current) {
        void saveClient(draftRef.current, { silent: true })
      }
    }
  }, [saveClient])

  return { draft, status, update, flush }
}
