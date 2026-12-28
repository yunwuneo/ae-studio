import { useState } from 'react'
import { ArrowDownUp, Check, Pencil, Send, Trash2, X } from 'lucide-react'
import type { LibraryItem, LibraryThought } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { Field } from './AssetFields'
import { notifyError } from './capture'
import { BUTTON, BUTTON_ACCENT_OUTLINE, BUTTON_BASE, BUTTON_DANGER, DIVIDER, ICON_BUTTON, ICON_BUTTON_BASE, ICON_BUTTON_DANGER, INPUT, formatAssetTime, shortcut } from './constants'

interface Props {
  item: LibraryItem
  onSummaryChange: (summaryNotes: string) => void
  onSummaryBlur: () => void
}

export function ThoughtTimeline({ item, onSummaryChange, onSummaryBlur }: Props) {
  const { platform, addLibraryThought, updateLibraryThought, deleteLibraryThought } = useWorkspaceStore()
  const [message, setMessage] = useState('')
  const [newestFirst, setNewestFirst] = useState(true)
  const [editing, setEditing] = useState<{ id: string; content: string }>()
  const [deleting, setDeleting] = useState<string>()
  const [busy, setBusy] = useState(false)
  const thoughts = newestFirst ? [...item.thoughtLog].reverse() : item.thoughtLog

  async function mutate(action: () => Promise<unknown>, onSuccess: () => void): Promise<void> {
    if (busy) return
    setBusy(true)
    try {
      await action()
      onSuccess()
    } catch (error) {
      notifyError(error, '无法保存想法')
    } finally {
      setBusy(false)
    }
  }

  const send = () => {
    if (message.trim() && item.thoughtLog.length < 500) {
      void mutate(() => addLibraryThought(item.id, message.trim()), () => setMessage(''))
    }
  }
  const save = () => {
    if (editing?.content.trim()) {
      void mutate(() => updateLibraryThought(item.id, editing.id, editing.content.trim()), () => setEditing(undefined))
    }
  }
  const startEdit = (thought: LibraryThought) => {
    setDeleting(undefined)
    setEditing({ id: thought.id, content: thought.content })
  }
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Field label="核心批注 / 借鉴要点">
          <textarea
            value={item.summaryNotes} rows={3} maxLength={20000} placeholder="这项资产有什么值得借鉴？"
            className={`${INPUT} w-full resize-y`}
            onChange={(event) => onSummaryChange(event.target.value)}
            onBlur={onSummaryBlur}
          />
        </Field>
        <div className="text-right text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">{item.summaryNotes.length} / 20000</div>
      </div>

      <section aria-label="想法时间线" className={`space-y-2.5 border-t pt-3 ${DIVIDER}`} onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing || (!editing && !deleting)) return
        event.preventDefault()
        event.stopPropagation()
        if (!busy) {
          setEditing(undefined)
          setDeleting(undefined)
        }
      }}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold">想法时间线 <span className="font-normal text-zinc-500 dark:text-zinc-400">{thoughts.length}</span></h3>
          <button type="button" className={`${ICON_BUTTON} gap-1 text-[11px]`} onClick={() => setNewestFirst(!newestFirst)}><ArrowDownUp className="size-3" />{newestFirst ? '最新在前' : '最早在前'}</button>
        </div>
        <div className="space-y-1.5">
          <textarea
            rows={2} value={message} maxLength={4000} disabled={busy || thoughts.length >= 500}
            placeholder={thoughts.length >= 500 ? '已达到 500 条想法' : '记录新的观察与用法…'}
            aria-label="新增想法" className={`${INPUT} w-full resize-y`}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing || !(event.metaKey || event.ctrlKey)) return
              event.preventDefault()
              send()
            }}
          />
          <div className="flex justify-end">
            <button type="button" className={`${BUTTON_BASE} ${BUTTON_ACCENT_OUTLINE}`} disabled={!message.trim() || busy || thoughts.length >= 500} onClick={send}><Send className="size-3" />记下想法 <span className="opacity-70">{shortcut(platform, platform === 'darwin' ? '↵' : 'Enter')}</span></button>
          </div>
        </div>

        {thoughts.length > 0 && (
          <ol className={`ml-1.5 space-y-2.5 border-l pl-3.5 ${DIVIDER}`}>
            {thoughts.map((thought) => (
              <li key={thought.id} className="relative">
                <span className="absolute top-2.5 -left-[17px] size-[5px] rounded-full bg-[#225d4e] dark:bg-emerald-400" />
                <div className="flex min-h-6 items-center justify-between gap-1">
                  <time dateTime={thought.createdAt} className="text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {formatAssetTime(thought.createdAt)}{thought.updatedAt !== thought.createdAt ? ' · 已编辑' : ''}
                  </time>
                  {editing?.id !== thought.id && deleting !== thought.id && (
                    <div className="flex">
                      <button type="button" className={ICON_BUTTON} aria-label="编辑想法" disabled={busy} onClick={() => startEdit(thought)}><Pencil className="size-3" /></button>
                      <button type="button" className={`${ICON_BUTTON_BASE} ${ICON_BUTTON_DANGER} p-1.5`} aria-label="删除想法" disabled={busy} onClick={() => { setEditing(undefined); setDeleting(thought.id) }}><Trash2 className="size-3" /></button>
                    </div>
                  )}
                </div>
                {editing?.id === thought.id ? (
                  <>
                    <textarea
                      autoFocus rows={3} maxLength={4000} value={editing.content} disabled={busy}
                      aria-label="编辑想法" className={`${INPUT} w-full resize-y`}
                      onChange={(event) => setEditing({ id: thought.id, content: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing) return
                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                          event.preventDefault()
                          save()
                        }
                      }}
                    />
                    <div className="mt-1 flex justify-end gap-1">
                      <button data-library-inline-cancel type="button" className={ICON_BUTTON} aria-label="取消编辑" disabled={busy} onClick={() => setEditing(undefined)}><X className="size-3.5" /></button>
                      <button type="button" className={`${BUTTON_BASE} ${BUTTON_ACCENT_OUTLINE}`} disabled={!editing.content.trim() || busy} onClick={save}><Check className="size-3.5" />保存</button>
                    </div>
                  </>
                ) : <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">{thought.content}</p>}
                {deleting === thought.id && (
                  <div className="mt-1 flex items-center gap-2 text-[11px]">
                    确认删除？
                    <button type="button" className={BUTTON_DANGER} disabled={busy} onClick={() => void mutate(() => deleteLibraryThought(item.id, thought.id), () => setDeleting(undefined))}>删除</button>
                    <button autoFocus data-library-inline-cancel type="button" className={BUTTON} disabled={busy} onClick={() => setDeleting(undefined)}>取消</button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
