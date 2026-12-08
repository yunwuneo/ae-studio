import { useCallback, useEffect, useRef, useState } from 'react'
import type { LibraryItem, SaveLibraryItemInput } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { notifyError } from './capture'

type EditableKey =
  | 'title' | 'category' | 'brandName' | 'sourceName' | 'sourceUrl' | 'tags' | 'highlights'
  | 'summaryNotes' | 'description' | 'linkedClientIds' | 'linkedProjectIds' | 'isStarred' | 'accentGradient'

export type AssetFields = Partial<Pick<SaveLibraryItemInput, EditableKey>>
type SaveState = 'saved' | 'saving' | 'error'
const activeSaves = new Map<string, Promise<LibraryItem>>()

export function saveAssetFields(itemId: string, fields: AssetFields): Promise<LibraryItem> {
  const save = async (): Promise<LibraryItem> => {
    const store = useWorkspaceStore.getState()
    if (!store.libraryItems.some(({ id }) => id === itemId)) throw new Error('未找到资产')
    return store.saveLibraryItem({ ...fields, id: itemId })
  }
  const previous = activeSaves.get(itemId)
  const task = previous ? previous.then(save, save) : save()
  activeSaves.set(itemId, task)
  const release = () => { if (activeSaves.get(itemId) === task) activeSaves.delete(itemId) }
  void task.then(release, release)
  return task
}

export function useAssetAutosave(item: LibraryItem) {
  const [draft, setDraft] = useState<AssetFields>({})
  const [status, setStatus] = useState<SaveState>('saved')
  const pending = useRef<AssetFields>({})
  const saving = useRef<Promise<boolean> | null>(null)
  const mounted = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const paused = useRef(false)

  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current)
    if (paused.current) return Promise.resolve(false)
    if (saving.current) return saving.current
    if (!Object.keys(pending.current).length) return Promise.resolve(true)

    const drain = async () => {
      while (!paused.current && Object.keys(pending.current).length) {
        const fields = pending.current
        pending.current = {}
        try {
          await saveAssetFields(item.id, fields)
          if (mounted.current) {
            setDraft((current) => {
              const next = { ...current }
              for (const key of Object.keys(fields) as EditableKey[]) {
                if (Object.is(next[key], fields[key])) delete next[key]
              }
              return next
            })
          }
        } catch (error) {
          pending.current = { ...fields, ...pending.current }
          if (!paused.current) {
            if (mounted.current) setStatus('error')
            notifyError(error, '自动保存失败')
          }
          return false
        }
      }
      if (!paused.current && mounted.current) setStatus('saved')
      return !paused.current
    }
    const task = drain().finally(() => { saving.current = null })
    saving.current = task
    return task
  }, [item.id])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      void flush()
    }
  }, [flush])

  const edit = (fields: AssetFields, immediate = false): void => {
    pending.current = { ...pending.current, ...fields }
    setDraft((current) => ({ ...current, ...fields }))
    setStatus('saving')
    window.clearTimeout(timer.current)
    if (immediate) void flush()
    else timer.current = window.setTimeout(() => void flush(), 600)
  }

  const pause = () => {
    paused.current = true
    window.clearTimeout(timer.current)
    return () => {
      paused.current = false
      setStatus(Object.keys(pending.current).length ? 'error' : saving.current ? 'saving' : 'saved')
    }
  }

  return { draft: { ...item, ...draft }, status, edit, flush, pause }
}
