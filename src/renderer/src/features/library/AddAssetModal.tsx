import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ClipboardPaste, FilePlus, Image, Link2, Loader2, StickyNote, Upload, X } from 'lucide-react'
import type { LibraryCategory, LibraryImportDefaults, LibraryItem, WebClipResult } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { BrandInput, CategoryField, Field, StringChips } from './AssetFields'
import { ColorPicker } from './AssetMedia'
import { fileEntries, imageBytes, LIBRARY_FILE_ACCEPT, MAX_PASTED_IMAGE_BYTES, notifyError, notifyImport, pastedImage } from './capture'
import { BUTTON, CHIP_ACTIVE, DIVIDER, ICON_BUTTON, INPUT, PRIMARY, documentFormat, shortcut, type NoteColor } from './constants'
import { LibraryDialog } from './LibraryDialog'
import { httpUrl } from './libraryModel'
import { RelationPillPicker } from './RelationPillPicker'

export const CAPTURE_TABS = [
  { id: 'url', label: '网页链接', icon: Link2 },
  { id: 'file', label: '本地文件', icon: FilePlus },
  { id: 'image', label: '粘贴图片', icon: Image },
  { id: 'note', label: '纯文字灵感', icon: StickyNote }
] as const

export type CaptureTab = typeof CAPTURE_TABS[number]['id']

export interface AddAssetOptions {
  defaultTab?: CaptureTab
  initialUrl?: string
  presetClientIds?: string[]
  presetProjectIds?: string[]
}

interface Props extends AddAssetOptions {
  onClose: () => void
  onCreated: (item: LibraryItem) => void
}

export function AddAssetModal({
  defaultTab = 'url', initialUrl = '', presetClientIds = [], presetProjectIds = [], onClose, onCreated
}: Props) {
  const { clients, projects, libraryItems, platform, previewLibraryUrl, notify } = useWorkspaceStore()
  const [tab, setTab] = useState(defaultTab)
  const [url, setUrl] = useState(initialUrl)
  const [skip, setSkip] = useState(false)
  const [preview, setPreview] = useState<WebClipResult | null>(null)
  const [previewError, setPreviewError] = useState(false)
  const [fileQueue, setFileQueue] = useState<ReturnType<typeof fileEntries>>([])
  const [draggingFiles, setDraggingFiles] = useState(false)
  const [clipboardFile, setClipboardFile] = useState<File>()
  const [coverFile, setCoverFile] = useState<File>()
  const [imagePreview, setImagePreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [more, setMore] = useState(Boolean(presetClientIds.length || presetProjectIds.length))
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [note, setNote] = useState('')
  const [sourceName, setSourceName] = useState('')
  const [category, setCategory] = useState<LibraryCategory>('spatial')
  const [brandName, setBrandName] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [linkedClientIds, setLinkedClientIds] = useState(presetClientIds)
  const [linkedProjectIds, setLinkedProjectIds] = useState(presetProjectIds)
  const [summaryNotes, setSummaryNotes] = useState('')
  const [color, setColor] = useState<NoteColor>('amber')
  const fileInput = useRef<HTMLInputElement>(null)
  const previewRequests = useRef(new Map<string, Promise<WebClipResult>>())
  const activeImage = tab === 'url' ? coverFile : tab === 'image' ? clipboardFile : undefined
  const validUrl = httpUrl(url)
  const loadingPreview = tab === 'url' && Boolean(validUrl && !skip && !preview && !previewError)
  const pasteShortcut = shortcut(platform, 'V')
  const brands = [...new Set(libraryItems.map((item) => item.brandName).filter(Boolean))].sort()

  useEffect(() => {
    if (tab !== 'url' || !validUrl || skip || preview || previewError) return
    let active = true
    const timer = window.setTimeout(() => {
      let request = previewRequests.current.get(validUrl)
      if (!request) {
        request = previewLibraryUrl(validUrl)
        previewRequests.current.set(validUrl, request)
      }
      void request.then((result) => {
        if (active) setPreview(result)
      }, () => {
        previewRequests.current.delete(validUrl)
        if (active) setPreviewError(true)
      })
    }, 350)
    return () => { active = false; window.clearTimeout(timer) }
  }, [validUrl, skip, tab, preview, previewError, previewLibraryUrl])

  useEffect(() => {
    if (!activeImage) {
      setImagePreview('')
      return
    }
    const objectUrl = URL.createObjectURL(activeImage)
    setImagePreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [activeImage])

  const queueFiles = (files: FileList): void => {
    const entries = fileEntries(files)
    if (files.length && !entries.length) notify('无法读取这些文件的位置', 'error')
    const combined = [...new Map([...fileQueue, ...entries].map((file) => [file.path, file])).values()]
    if (combined.length > 50) notify('每次最多导入 50 个文件', 'error')
    setFileQueue(combined.slice(0, 50))
  }

  const acceptImage = (file: File): void => {
    if (file.size === 0 || file.size > MAX_PASTED_IMAGE_BYTES) {
      notify(file.size === 0 ? '该图片为空' : '请选择 15 MB 以内的图片', 'error')
      return
    }
    if (tab === 'url') setCoverFile(file)
    else setClipboardFile(file)
  }

  const finish = async (nativeImage = false): Promise<void> => {
    if (busy) return
    const store = useWorkspaceStore.getState()
    const defaults: LibraryImportDefaults = {
      category, brandName: brandName.trim(), tags, linkedClientIds, linkedProjectIds, summaryNotes,
      ...(tab === 'note' ? { accentGradient: color } : {})
    }
    const enteredTitle = title.trim() || undefined
    setBusy(true)
    try {
      if (tab === 'url' && validUrl) {
        const result = await store.createLibraryItemFromUrl({
          url: validUrl,
          title: enteredTitle,
          sourceName: sourceName.trim() || undefined,
          description: description.trim() || undefined,
          coverBytes: coverFile ? await imageBytes(coverFile) : undefined,
          defaults
        })
        if (result.deduplicated) notify('该链接已在资产库', 'info')
        else if (result.preview.status !== 'ok') notify('已保存链接，可继续补充网页内容与封面', 'info')
        else notify('已收录网页资产', 'success')
        onCreated(result.item)
      } else if (tab === 'file' && fileQueue.length) {
        const result = await store.importLibraryFilePaths(fileQueue.map((file) => file.path), defaults)
        notifyImport(result)
        if (!result.failed.length) {
          const item = result.imported[0] ?? useWorkspaceStore.getState().libraryItems.find(({ id }) => id === result.deduplicatedIds[0])
          if (item) onCreated(item)
          else onClose()
        } else {
          const failed = new Set(result.failed.map(({ fileName }) => fileName))
          setFileQueue((queue) => queue.filter(({ name }) => failed.has(name.slice(0, 260))))
        }
      } else if (tab === 'image' && (nativeImage || clipboardFile)) {
        const item = await store.importLibraryClipboardImage(nativeImage
          ? { mode: 'native', title: enteredTitle, defaults }
          : { mode: 'bytes', bytes: await imageBytes(clipboardFile!), title: enteredTitle, defaults })
        notify('剪贴板图片已收录', 'success')
        onCreated(item)
      } else if (tab === 'note' && note.trim()) {
        const item = await store.saveLibraryItem({
          ...defaults, kind: 'note', title: enteredTitle ?? note.trim().split('\n')[0].slice(0, 200), description: note.trim()
        })
        notify('灵感已收录', 'success')
        onCreated(item)
      }
    } catch (error) {
      notifyError(error, '资产收录失败')
    } finally {
      setBusy(false)
    }
  }

  const ready = { url: Boolean(validUrl), file: !!fileQueue.length, image: Boolean(clipboardFile), note: !!note.trim() }[tab]
  function submit(event: FormEvent): void {
    event.preventDefault()
    if (ready) void finish()
  }

  return (
    <LibraryDialog title="新增资产" onClose={() => { if (!busy) onClose() }} busy={busy}>
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing ||
              !(event.metaKey || event.ctrlKey) || busy || !ready) return
          event.preventDefault()
          void finish()
        }}
        onPaste={(event) => {
          if (busy || (tab !== 'url' && tab !== 'image')) return
          const file = pastedImage(event.clipboardData)
          if (!file) return
          event.preventDefault()
          event.stopPropagation()
          acceptImage(file)
        }}
      >
        <div className={`grid shrink-0 grid-cols-4 gap-1 border-b px-4 py-2 ${DIVIDER}`} role="group" aria-label="录入方式">
          {CAPTURE_TABS.map(({ id, icon: Icon, label }) => (
            <button
              type="button" key={id} aria-pressed={tab === id} disabled={busy}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-xs font-medium ${tab === id ? CHIP_ACTIVE : 'text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'}`}
              onClick={() => setTab(id)}
            >
              <Icon className="size-3.5 shrink-0" />{label}
            </button>
          ))}
        </div>

        <fieldset disabled={busy} className="min-h-0 space-y-4 overflow-y-auto px-4 py-4">
          {tab === 'url' && (
            <div className="space-y-2">
              <Field label="网页链接">
                <input
                  data-autofocus type="url" maxLength={2048} className={`${INPUT} w-full`}
                  placeholder="https://…" value={url}
                  onChange={(event) => {
                    setUrl(event.target.value)
                    setPreview(null)
                    setPreviewError(false)
                  }}
                />
              </Field>
              {url.trim() && !validUrl && <p className="text-xs text-amber-800 dark:text-amber-300">请输入完整的 HTTP 或 HTTPS 链接</p>}
              {loadingPreview && (
                <div className="flex items-center gap-3 rounded-xl bg-black/[0.04] p-3 text-xs text-zinc-500 dark:text-zinc-400 dark:bg-white/[0.06]" role="status">
                  <div className="h-10 w-16 shrink-0 animate-pulse rounded bg-zinc-300/65 dark:bg-zinc-600/70" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-2 w-2/3 animate-pulse rounded bg-zinc-300/65 dark:bg-zinc-600/70" />
                    <span className="flex items-center gap-1.5"><Loader2 className="size-3 animate-spin" />正在抓取网页预览</span>
                  </div>
                  <button type="button" className={BUTTON} onClick={() => setSkip(true)}>跳过，手动填写</button>
                </div>
              )}
              {skip && validUrl && <button type="button" className={BUTTON} onClick={() => setSkip(false)}>抓取预览</button>}
              {!skip && preview?.status === 'ok' && (
                <div className="flex gap-3 rounded-xl bg-[#225d4e]/8 dark:bg-emerald-500/12 p-3">
                  {preview.remoteImageUrl && <Image aria-label="网页含封面" className="mt-0.5 size-4 shrink-0 text-[#225d4e] dark:text-emerald-300" />}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{preview.title}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{preview.sourceName}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-300">{preview.description}</p>
                  </div>
                </div>
              )}
              {!skip && (previewError || (preview && preview.status !== 'ok')) && (
                <p className="rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-300">
                  {preview?.note || '网页暂时无法预览'}。可手动填写，并用 {pasteShortcut} 粘贴截图作封面。
                </p>
              )}
              {imagePreview ? (
                <div className="flex items-center gap-2 rounded-lg bg-black/[0.04] p-2 dark:bg-white/[0.06]">
                  <img src={imagePreview} alt="网页封面预览" referrerPolicy="no-referrer" className="h-16 max-w-40 rounded object-contain" />
                  <span className="flex-1 text-xs">自定义网页封面</span>
                  <button type="button" aria-label="移除封面" className={ICON_BUTTON} onClick={() => setCoverFile(undefined)}><X className="size-4" /></button>
                </div>
              ) : <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{pasteShortcut} 粘贴截图作封面</p>}
            </div>
          )}

          {tab === 'file' && (
            <div className="space-y-2">
              <div
                className={`flex flex-col items-center gap-2 rounded-xl border border-dashed p-5 text-center text-xs ${draggingFiles
                  ? 'border-[#225d4e] bg-[#225d4e]/10 text-[#225d4e] dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-[#225d4e]/40 bg-[#225d4e]/5 text-zinc-500 dark:border-emerald-400/40 dark:bg-emerald-500/12 dark:text-zinc-400'}`}
                onDragOver={(event) => {
                  if (busy || !event.dataTransfer.types.includes('Files')) return
                  event.preventDefault()
                  event.stopPropagation()
                  event.dataTransfer.dropEffect = 'copy'
                  setDraggingFiles(true)
                }}
                onDragLeave={(event) => {
                  if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDraggingFiles(false)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  setDraggingFiles(false)
                  if (!busy) queueFiles(event.dataTransfer.files)
                }}
              >
                <Upload className="size-5 text-[#225d4e] dark:text-emerald-300" />
                拖拽图片或文档到这里
                <button type="button" className={BUTTON} onClick={() => fileInput.current?.click()}>选择本地文件…</button>
                <input
                  ref={fileInput} type="file" multiple accept={LIBRARY_FILE_ACCEPT} hidden
                  onChange={(event) => {
                    if (event.target.files) queueFiles(event.target.files)
                    event.target.value = ''
                  }}
                />
              </div>
              {fileQueue.length > 0 && (
                <ul className={`max-h-32 divide-y overflow-auto rounded-lg border ${DIVIDER}`} aria-label="待归档文件">
                  {fileQueue.map(({ path, name, file }) => (
                    <li key={path} className="flex items-center gap-2 px-2.5 py-0.5 text-xs">
                      <QueuedFilePreview file={file} />
                      <span className="flex-1 truncate" title={name}>{name}</span>
                      <button type="button" className={ICON_BUTTON} aria-label={`从队列移除 ${name}`} onClick={() => setFileQueue((queue) => queue.filter((file) => file.path !== path))}><X className="size-3.5" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === 'image' && (
            <div data-paste-scope="local" className="space-y-2 rounded-xl border border-dashed border-black/[0.1] p-4 text-center dark:border-white/[0.12]">
              {imagePreview ? <img src={imagePreview} alt="剪贴板图片预览" referrerPolicy="no-referrer" className="mx-auto max-h-44 rounded-lg object-contain" /> : <ClipboardPaste className="mx-auto size-6 text-zinc-400" />}
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{pasteShortcut} 粘贴图片预览</p>
              <button type="button" className={BUTTON} onClick={() => void finish(true)}>读取剪贴板图片并收录</button>
            </div>
          )}

          {tab === 'note' && (
            <div className="space-y-2">
              <Field label="灵感正文">
                <textarea data-autofocus className={`${INPUT} w-full resize-y`} rows={5} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="记下一个空间构想、观察或值得借鉴的做法…" />
              </Field>
              <ColorPicker value={color} onChange={setColor} />
            </div>
          )}

          {tab !== 'file' && (
            <Field label="标题">
              <input className={`${INPUT} w-full`} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={tab === 'url' ? preview?.title || '自动取网页标题' : tab === 'note' ? '默认取正文首行' : '剪贴板图片'} />
            </Field>
          )}
          {tab === 'url' && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="来源名"><input className={`${INPUT} w-full`} maxLength={80} value={sourceName} onChange={(event) => setSourceName(event.target.value)} placeholder={preview?.sourceName || '网站名称'} /></Field>
              <Field label="网页摘要"><textarea rows={2} className={`${INPUT} w-full resize-y`} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={preview?.description || '可选'} /></Field>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <CategoryField value={category} onChange={setCategory} />
            <BrandInput value={brandName} brands={brands} onChange={setBrandName} />
          </div>
          <StringChips label="标签" values={tags} onChange={setTags} maxCount={30} maxLength={40} />
          <details open={more} onToggle={(event) => setMore(event.currentTarget.open)} className={`rounded-lg border p-2.5 ${DIVIDER}`}>
            <summary className="cursor-pointer text-xs font-medium text-zinc-600 dark:text-zinc-300">更多关联与批注</summary>
            <div className="mt-3 space-y-3">
              <RelationPillPicker label="关联客户大脑" options={clients} value={linkedClientIds} onChange={setLinkedClientIds} />
              <RelationPillPicker label="关联项目" options={projects} value={linkedProjectIds} onChange={setLinkedProjectIds} />
              <Field label="核心批注"><textarea className={`${INPUT} w-full resize-y`} rows={2} maxLength={20000} value={summaryNotes} onChange={(event) => setSummaryNotes(event.target.value)} /></Field>
            </div>
          </details>
        </fieldset>

        <footer className={`flex shrink-0 justify-end gap-2 border-t px-4 py-3 ${DIVIDER}`}>
          <button type="button" className={BUTTON} disabled={busy} onClick={onClose}>取消</button>
          <button type="submit" className={PRIMARY} disabled={busy || !ready}>
            {busy && <Loader2 className="size-3.5 animate-spin" />}
            {busy ? '正在收录…' : tab === 'file' && fileQueue.length ? `归档 ${fileQueue.length} 个文件` : '收录到资产库'}
          </button>
        </footer>
      </form>
    </LibraryDialog>
  )
}

function QueuedFilePreview({ file }: { file: File }) {
  const image = file.type.startsWith('image/')
  const [source, setSource] = useState('')
  const [failed, setFailed] = useState(false)
  const format = documentFormat(file.name.split('.').at(-1))
  useEffect(() => {
    if (!image) return
    const url = URL.createObjectURL(file)
    setSource(url)
    setFailed(false)
    return () => URL.revokeObjectURL(url)
  }, [file, image])
  return source && !failed
    ? <img src={source} alt="" referrerPolicy="no-referrer" className="size-7 shrink-0 rounded object-cover" onError={() => setFailed(true)} />
    : <span className={`grid h-7 min-w-7 shrink-0 place-items-center rounded px-1 text-[9px] font-medium ${format.tone}`}>{format.label}</span>
}
