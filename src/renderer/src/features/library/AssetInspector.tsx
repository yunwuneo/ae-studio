import { useRef, useState, type ClipboardEvent, type CSSProperties, type DragEvent } from 'react'
import { ArrowDown, ArrowUp, Check, ClipboardPaste, ExternalLink, FileUp, FolderOpen, Maximize2, Plus, RefreshCw, Star, Trash2, X } from 'lucide-react'
import type { LibraryItem } from '@shared/types'
import { ConfirmAlert } from '../../components/ui/ConfirmAlert'
import { SaveStateDot } from '../../components/ui/SaveStateDot'
import { usePresence } from '../../components/ui/usePresence'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { openAssetFile, openAssetSource } from './assetActions'
import { BrandInput, CategoryField, Field, StringChips } from './AssetFields'
import { AssetCover, ColorPicker, KindBadge } from './AssetMedia'
import { imageBytes, notifyError, pastedImage } from './capture'
import { BUTTON, BUTTON_ACCENT_OUTLINE, BUTTON_BASE, CHIP, DIVIDER, ICON_BUTTON, ICON_BUTTON_BASE, ICON_BUTTON_DANGER, INPUT, PRIMARY, fileManagerLabel, formatAssetTime, shortcut } from './constants'
import { assetCovers, httpUrl, type LibraryEntry } from './libraryModel'
import { ProjectZoneSelect } from './ProjectZoneSelect'
import { AnchoredPopover, RelationPillPicker } from './RelationPillPicker'
import { ThoughtTimeline } from './ThoughtTimeline'
import { useAssetAutosave } from './useAssetAutosave'

interface Props {
  entry: LibraryEntry
  inline: boolean
  promoteBusy: boolean
  projectMenuRequest: number
  canMove: boolean
  onPromote: () => void
  onClose: () => void
  onMove: (amount: number) => void
  onViewImage: () => void
  open?: boolean
  direction?: number
}

export function AssetInspector({
  entry,
  inline,
  promoteBusy,
  projectMenuRequest,
  canMove,
  onPromote,
  onClose,
  onMove,
  onViewImage,
  open = true,
  direction = 1
}: Props) {
  const { mounted, visible } = usePresence(open, 200)
  const { item, pending } = entry
  if (!inline && !mounted) return null

  const switchEnterStyle = {
    '--ae-enter-x': '0px',
    '--ae-enter-y': `${direction >= 0 ? 6 : -6}px`
  } as CSSProperties

  return (
    <aside
      aria-label="资产详情"
      style={
        inline
          ? undefined
          : { transition: 'transform 220ms var(--ease-out-expo), opacity 170ms ease' }
      }
      className={`flex h-full flex-col border-l bg-white dark:bg-[#17181B] ${DIVIDER} ${
        inline
          ? 'w-[400px] shrink-0'
          : `absolute inset-y-0 right-0 z-20 w-[min(400px,100%)] shadow-[-12px_0_32px_rgba(0,0,0,0.06)] dark:shadow-[-12px_0_32px_rgba(0,0,0,0.4)] ${
              visible ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0 pointer-events-none'
            }`
      }`}
    >
      {pending ? (
        <div key={entry.key} style={switchEnterStyle} className="ae-enter flex h-full flex-col">
          <InspectorHeader item={item} canMove={canMove} onMove={onMove} onClose={onClose} />
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
              <span>仅存于项目「{pending.project.name}」</span>
              <button type="button" className={BUTTON} onClick={onPromote} disabled={promoteBusy}>{promoteBusy ? '沉淀中…' : '沉淀到个人库'}</button>
            </div>
            <div className={`overflow-hidden rounded-lg ${item.kind === 'note' && !assetCovers(item).length ? 'h-24' : 'h-36'}`}><AssetCover item={item} /></div>
            <h3 className="break-words text-sm font-semibold">{item.title}</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{[item.brandName, item.sourceName].filter(Boolean).join(' · ')}</p>
            {item.summaryNotes && <p className="whitespace-pre-wrap break-words text-xs">{item.summaryNotes}</p>}
            {item.highlights.length > 0 && <ul className="list-disc space-y-1 pl-4 text-xs">{item.highlights.map((text, index) => <li key={index}>{text}</li>)}</ul>}
            <div className="flex flex-wrap gap-1">{item.tags.map((tag, index) => <span key={index} className={CHIP}>{tag}</span>)}</div>
          </div>
          <footer className={`flex shrink-0 gap-2 border-t p-3 ${DIVIDER}`}>
            {item.kind !== 'document' && assetCovers(item).length > 0 && <button type="button" className={BUTTON} onClick={onViewImage}>查看大图</button>}
            {httpUrl(item.sourceUrl) && <button type="button" className={BUTTON} onClick={() => void openAssetSource(item.sourceUrl)}>打开来源</button>}
          </footer>
        </div>
      ) : (
        <EditableInspector
          key={item.id}
          item={item}
          enterStyle={switchEnterStyle}
          {...{ projectMenuRequest, canMove, onClose, onMove, onViewImage }}
        />
      )}
    </aside>
  )
}

interface HeaderProps {
  item: LibraryItem
  saveStatus?: 'saved' | 'saving' | 'error'
  savedAt?: string
  onStar?: () => void
  retry?: () => void
  canMove: boolean
  onMove: (amount: number) => void
  onClose: () => void
}

function InspectorHeader({ item, saveStatus, savedAt, onStar, retry, canMove, onMove, onClose }: HeaderProps) {
  return (
    <header className={`flex h-12 shrink-0 items-center gap-1.5 border-b px-3 ${DIVIDER}`}>
      <KindBadge kind={item.kind} />
      <div className="ml-0.5 flex flex-1 items-center gap-1.5 min-w-0">
        {saveStatus && <SaveStateDot status={saveStatus} savedAt={savedAt} onRetry={retry} />}
        {saveStatus === 'error' && retry && (
          <button type="button" className="text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400" onClick={retry}>
            重试
          </button>
        )}
      </div>
      {onStar && <button type="button" className={ICON_BUTTON} title="精选资产" aria-label="精选资产" aria-pressed={item.isStarred} onClick={onStar}><Star className={`size-4 ${item.isStarred ? 'fill-amber-400 text-amber-500' : ''}`} /></button>}
      <button type="button" className={ICON_BUTTON} title="上一项 ↑" aria-label="上一项" disabled={!canMove} onClick={() => onMove(-1)}><ArrowUp className="size-3.5" /></button>
      <button type="button" className={ICON_BUTTON} title="下一项 ↓" aria-label="下一项" disabled={!canMove} onClick={() => onMove(1)}><ArrowDown className="size-3.5" /></button>
      <button type="button" className={ICON_BUTTON} aria-label="关闭资产详情" onClick={onClose}><X className="size-4" /></button>
    </header>
  )
}

function EditableInspector({ item, enterStyle, canMove, onMove, onClose, onViewImage, projectMenuRequest }: {
  item: LibraryItem
  enterStyle: CSSProperties
  canMove: boolean
  onMove: (amount: number) => void
  onClose: () => void
  onViewImage: () => void
  projectMenuRequest: number
}) {
  const { libraryItems, clients, projects, openClient, selectProject, setStrategySubView, deleteLibraryItem, notify } = useWorkspaceStore()
  const { draft, status, edit, flush, pause } = useAssetAutosave(item)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const brands = [...new Set(libraryItems.map(({ brandName }) => brandName).filter(Boolean))].sort()
  const saveOnBlur = () => { void flush() }
  const assetSource = httpUrl(draft.sourceUrl)
  const hasCover = assetCovers(item).length > 0

  async function remove(): Promise<void> {
    const resume = pause()
    setDeleting(true)
    try {
      const result = await deleteLibraryItem(item.id)
      if (!result.ok) throw new Error('未能删除该资产')
      notify('已从个人资产库删除', 'success')
      onClose()
    } catch (error) {
      resume()
      notifyError(error, '未能删除该资产')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <InspectorHeader
        item={draft}
        saveStatus={status}
        savedAt={formatAssetTime(item.updatedAt, true)}
        retry={status === 'error' ? saveOnBlur : undefined}
        onStar={() => edit({ isStarred: !draft.isStarred }, true)}
        {...{ canMove, onMove, onClose }}
      />
      <div style={enterStyle} className="ae-enter min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 selectable">
        <InspectorMedia item={draft} flush={flush} onViewImage={onViewImage} onColor={(accentGradient) => edit({ accentGradient })} />

        <div className="space-y-2.5">
          <Field label="标题"><input className={`${INPUT} w-full font-medium`} value={draft.title} maxLength={200} onChange={(event) => edit({ title: event.target.value })} onBlur={saveOnBlur} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <CategoryField value={draft.category} onChange={(category) => edit({ category }, true)} />
            <BrandInput value={draft.brandName} brands={brands} onChange={(brandName) => edit({ brandName })} onBlur={saveOnBlur} />
          </div>
          {draft.kind === 'note' && (
            <Field label="灵感正文"><textarea rows={3} className={`${INPUT} w-full resize-y`} maxLength={2000} value={draft.description} onChange={(event) => edit({ description: event.target.value })} onBlur={saveOnBlur} /></Field>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field label="来源名"><input className={`${INPUT} w-full`} value={draft.sourceName} maxLength={80} onChange={(event) => edit({ sourceName: event.target.value })} onBlur={saveOnBlur} /></Field>
            <Field label="来源链接"><input className={`${INPUT} w-full`} type="url" value={draft.sourceUrl} maxLength={2048} onChange={(event) => edit({ sourceUrl: event.target.value })} onBlur={saveOnBlur} spellCheck={false} /></Field>
          </div>
          <StringChips label="标签" values={draft.tags} onChange={(tags) => edit({ tags }, true)} maxCount={30} maxLength={40} />
          <StringChips label="借鉴亮点" values={draft.highlights} onChange={(highlights) => edit({ highlights }, true)} maxCount={20} maxLength={300} multiline />
        </div>

        <div className={`space-y-2.5 border-y py-3 ${DIVIDER}`}>
          <RelationPillPicker label="关联客户大脑" options={clients} value={draft.linkedClientIds} onChange={(linkedClientIds) => edit({ linkedClientIds }, true)} onNavigate={openClient} />
          <RelationPillPicker
            label="关联项目" options={projects} value={draft.linkedProjectIds}
            onChange={(linkedProjectIds) => edit({ linkedProjectIds }, true)}
            onNavigate={(id) => { selectProject(id, 'strategy'); setStrategySubView('moodboard') }}
          />
        </div>

        <ThoughtTimeline item={draft} onSummaryChange={(summaryNotes) => edit({ summaryNotes })} onSummaryBlur={saveOnBlur} />
      </div>

      <footer className={`flex shrink-0 flex-wrap items-center gap-2 border-t p-3 ${DIVIDER}`}>
        <ProjectMenu key={projectMenuRequest} itemId={item.id} initiallyOpen={projectMenuRequest > 0} flush={flush} />
        {draft.kind === 'document' && item.attachment && <button type="button" className={BUTTON} onClick={() => void openAssetFile(item)}>打开原件</button>}
        {(draft.kind === 'web_link' || draft.kind === 'image') && assetSource && <button type="button" className={BUTTON} onClick={() => void openAssetSource(assetSource)}><ExternalLink className="size-3.5" />打开外链</button>}
        {draft.kind !== 'document' && hasCover && <button type="button" className={BUTTON} onClick={onViewImage}>查看大图</button>}
        <button type="button" className={`${ICON_BUTTON_BASE} ${ICON_BUTTON_DANGER} ml-auto p-1.5`} title="删除个人资产" aria-label="删除个人资产" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" /></button>
      </footer>
      <ConfirmAlert
        open={confirmDelete}
        title={`删除「${item.title}」？`}
        description="已引入各项目的副本会保留，原件与批注将从资产库删除。"
        confirmLabel="删除"
        cancelLabel="取消"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDelete(false)
        }}
        onConfirm={() => void remove()}
      />
    </div>
  )
}

function InspectorMedia({ item, flush, onViewImage, onColor }: {
  item: LibraryItem
  flush: () => Promise<boolean>
  onViewImage: () => void
  onColor: (color: string) => void
}) {
  const { platform, setLibraryItemCoverBytes, setLibraryItemCoverDialog, refetchLibraryItemUrl, notify } = useWorkspaceStore()
  const [busy, setBusy] = useState(false)
  const [refetchChoice, setRefetchChoice] = useState(false)
  const refetchTrigger = useRef<HTMLButtonElement>(null)
  const confirmRefetch = useRef<HTMLButtonElement>(null)
  const [dragging, setDragging] = useState(false)
  const media = useRef<HTMLDivElement>(null)
  const hasCover = assetCovers(item).length > 0

  function closeRefetchChoice(): void {
    setRefetchChoice(false)
    requestAnimationFrame(() => refetchTrigger.current?.focus())
  }

  const action = async (run: () => Promise<unknown>, fallback: string) => {
    if (busy) return
    setBusy(true)
    try {
      await run()
    } catch (error) {
      notifyError(error, fallback)
    } finally {
      setBusy(false)
    }
  }

  const setCover = (file?: File) => action(async () => {
    await setLibraryItemCoverBytes(file
      ? { itemId: item.id, mode: 'bytes', bytes: await imageBytes(file) }
      : { itemId: item.id, mode: 'native' })
    notify('封面已更新', 'success')
  }, '无法更换封面')

  function drop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    const file = pastedImage(event.dataTransfer) ?? Array.from(event.dataTransfer.files)
      .find(({ name }) => /\.(png|jpe?g|webp|gif)$/i.test(name))
    if (file) void setCover(file)
    else notify('请拖入图片文件作为封面', 'info')
  }

  function paste(event: ClipboardEvent<HTMLDivElement>): void {
    const file = pastedImage(event.clipboardData)
    if (!file) return
    event.preventDefault()
    event.stopPropagation()
    void setCover(file)
  }

  const refetch = (overwrite: boolean) => action(async () => {
    if (!await flush()) return
    setRefetchChoice(false)
    const { preview } = await refetchLibraryItemUrl(item.id, overwrite)
    notify(preview.status === 'ok' ? '网页信息已更新' : preview.note || '未能抓取完整网页', preview.status === 'ok' ? 'success' : 'info')
  }, '网页抓取失败')

  if (item.kind === 'document') {
    return (
      <div className="space-y-2">
        <div className="h-16 overflow-hidden rounded-lg"><AssetCover item={item} /></div>
        {item.attachment && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON} onClick={() => void openAssetFile(item)}><ExternalLink className="size-3.5" />打开原文件</button>
            <button type="button" className={BUTTON} onClick={() => void openAssetFile(item, true)}><FolderOpen className="size-3.5" />{fileManagerLabel(platform)}</button>
          </div>
        )}
        <details className={`rounded-lg border p-2.5 text-xs ${DIVIDER}`}>
          <summary className="cursor-pointer font-medium">文档提取摘要</summary>
          <p className="mt-2 whitespace-pre-wrap break-words text-zinc-600 dark:text-zinc-300">{item.extractedExcerpt || item.attachment?.parseNote || '此文档暂无提取摘要'}</p>
          {item.extractedExcerpt && (
            <button type="button" className={`${BUTTON} mt-2`} onClick={() => {
              void navigator.clipboard.writeText(item.extractedExcerpt).then(
                () => notify('文档摘要已复制', 'success'),
                (error) => notifyError(error, '无法复制文档摘要')
              )
            }}>复制摘要</button>
          )}
        </details>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div
        ref={media} data-library-cover-drop data-paste-scope="local" tabIndex={0} aria-label={`资产封面，${shortcut(platform, 'V')} 更换封面`}
        className={`group relative overflow-hidden rounded-lg outline-offset-2 ${dragging ? 'outline-2 outline-[#225d4e] dark:outline-emerald-400' : ''}`}
        onPaste={paste}
        onDragEnter={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          event.stopPropagation()
          setDragging(true)
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = 'copy'
        }}
        onDragLeave={(event) => {
          event.stopPropagation()
          if (!(event.relatedTarget instanceof Node) || !media.current?.contains(event.relatedTarget)) setDragging(false)
        }}
        onDrop={drop}
      >
        {hasCover ? (
          <button type="button" className="block h-36 w-full cursor-zoom-in" aria-label="查看大图" onClick={onViewImage}><AssetCover item={item} /></button>
        ) : <div className="h-24"><AssetCover item={item} /></div>}
        <div className="absolute right-2 bottom-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          {hasCover && <button type="button" className={BUTTON} title="查看大图" aria-label="查看大图" onClick={onViewImage}><Maximize2 className="size-3.5" /></button>}
          <button type="button" className={BUTTON} title="更换封面" aria-label="更换封面" disabled={busy} onClick={() => void action(() => setLibraryItemCoverDialog(item.id), '无法更换封面')}><FileUp className="size-3.5" /></button>
          <button type="button" className={BUTTON} title="粘贴封面" aria-label="粘贴封面" disabled={busy} onClick={() => void setCover()}><ClipboardPaste className="size-3.5" /></button>
        </div>
        {dragging && <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#225d4e]/80 text-xs font-semibold text-white">松开更换封面</div>}
      </div>
      {item.kind === 'note' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ColorPicker value={item.accentGradient} onChange={onColor} />
          {!hasCover && <button type="button" className={BUTTON} disabled={busy} onClick={() => void action(() => setLibraryItemCoverDialog(item.id), '无法添加封面')}>添加配图封面</button>}
        </div>
      )}
      {(item.kind === 'web_link' || item.captureSource === 'web_clip') && httpUrl(item.sourceUrl) && (
        refetchChoice ? (
          <div className="flex flex-wrap gap-1 rounded-lg bg-amber-500/10 p-2" onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
            event.preventDefault()
            event.stopPropagation()
            closeRefetchChoice()
          }}>
            <button ref={confirmRefetch} type="button" className={BUTTON} disabled={busy} onClick={() => void refetch(false)}>仅补空字段</button>
            <button type="button" className={BUTTON} disabled={busy} onClick={() => void refetch(true)}>覆盖标题与封面</button>
            <button data-library-inline-cancel type="button" className={ICON_BUTTON} disabled={busy} onClick={closeRefetchChoice}>忽略</button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="line-clamp-2 text-[11px] text-zinc-500 dark:text-zinc-400">{item.webFetchStatus === 'ok' ? '网页信息已抓取' : item.webFetchNote}</span>
            <button ref={refetchTrigger} type="button" className={`${BUTTON} shrink-0`} disabled={busy} onClick={() => {
              if (item.title.trim() || hasCover) {
                setRefetchChoice(true)
                requestAnimationFrame(() => confirmRefetch.current?.focus())
              } else void refetch(false)
            }}><RefreshCw className="size-3.5" />{busy ? '处理中…' : '重新抓取'}</button>
          </div>
        )
      )}
    </div>
  )
}

function ProjectMenu({ itemId, initiallyOpen, flush }: { itemId: string; initiallyOpen: boolean; flush: () => Promise<boolean> }) {
  const { projects, addLibraryItemToProject, notify } = useWorkspaceStore()
  const [open, setOpen] = useState(initiallyOpen)
  const [projectId, setProjectId] = useState('')
  const [zone, setZone] = useState('')
  const [busy, setBusy] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const project = projects.find((entry) => entry.id === projectId)
  const isAdded = project?.references.some((ref) => ref.libraryItemId === itemId)
  const add = async (): Promise<void> => {
    if (!project || busy || isAdded) return
    setBusy(true)
    try {
      if (!await flush()) return
      await addLibraryItemToProject({ libraryItemId: itemId, projectId, linkedZone: zone })
      notify(`已引入项目「${project.name}」`, 'success')
      setOpen(false)
    } catch (error) {
      notifyError(error, '无法引入该项目')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <button ref={trigger} type="button" className={`${BUTTON_BASE} ${BUTTON_ACCENT_OUTLINE}`} aria-expanded={open} onClick={() => { if (!busy) setOpen(!open) }}><Plus className="size-3.5" />引入到项目…</button>
      {open && (
        <AnchoredPopover trigger={trigger} width={288} className="space-y-2 p-2.5" busy={busy} onClose={() => setOpen(false)}>
          <div className="max-h-44 space-y-0.5 overflow-y-auto">
            {projects.map(({ id, name, references }) => {
              const added = references.some((ref) => ref.libraryItemId === itemId)
              return (
                <button
                  type="button" key={id} disabled={busy || added} aria-pressed={id === projectId}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs disabled:text-zinc-500 dark:disabled:text-zinc-400 ${id === projectId ? 'bg-[#225d4e]/10 dark:bg-emerald-500/15 text-[#225d4e] dark:text-emerald-300' : 'enabled:hover:bg-black/[0.04] dark:enabled:hover:bg-white/[0.07]'}`}
                  onClick={() => { setProjectId(id); setZone('') }}
                >
                  <span className="truncate">{name}</span>
                  {added && <span className="flex shrink-0 items-center gap-1 text-[10px]"><Check className="size-3" />已引入</span>}
                </button>
              )
            })}
            {!projects.length && <p className="p-2 text-xs text-zinc-500 dark:text-zinc-400">暂无可引入的项目</p>}
          </div>
          {project && <ProjectZoneSelect project={project} value={zone} onChange={setZone} disabled={busy} />}
          <button type="button" className={`${PRIMARY} w-full`} disabled={!project || busy || isAdded} onClick={() => void add()}>{busy ? '引入中…' : '引入资产'}</button>
        </AnchoredPopover>
      )}
    </div>
  )
}
