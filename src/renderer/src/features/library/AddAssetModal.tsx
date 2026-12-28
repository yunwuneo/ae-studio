import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ClipboardPaste, FilePlus, Image, Link2, Loader2, StickyNote, Upload, X } from 'lucide-react'
import type { LibraryCategory, LibraryImportDefaults, LibraryItem, WebClipResult } from '@shared/types'
import {
  Disclosure,
  GroupedRow,
  GroupedSection,
  INLINE_INPUT,
  INLINE_SELECT,
  SelectChevron
} from '../../components/ui/GroupedList'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { SHEET_BTN_PRIMARY, SHEET_BTN_SECONDARY, SHEET_KBD } from '../../components/ui/sheetButtons'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { CategoryOptions } from './AssetFields'
import { ColorPicker } from './AssetMedia'
import { fileEntries, imageBytes, LIBRARY_FILE_ACCEPT, MAX_PASTED_IMAGE_BYTES, notifyError, notifyImport, pastedImage } from './capture'
import { CHIP, ICON_BUTTON, documentFormat, shortcut, type NoteColor } from './constants'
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
  const brandListId = useId()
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
  const [tagDraft, setTagDraft] = useState('')
  const [linkedClientIds, setLinkedClientIds] = useState(presetClientIds)
  const [linkedProjectIds, setLinkedProjectIds] = useState(presetProjectIds)
  const [summaryNotes, setSummaryNotes] = useState('')
  const [color, setColor] = useState<NoteColor>('amber')
  const [hasTopScroll, setHasTopScroll] = useState(false)
  const [hasBottomOverflow, setHasBottomOverflow] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLFieldSetElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const previewRequests = useRef(new Map<string, Promise<WebClipResult>>())
  const activeImage = tab === 'url' ? coverFile : tab === 'image' ? clipboardFile : undefined
  const validUrl = httpUrl(url)
  const loadingPreview = tab === 'url' && Boolean(validUrl && !skip && !preview && !previewError)
  const pasteShortcut = shortcut(platform, 'V')
  const brands = [...new Set(libraryItems.map((item) => item.brandName).filter(Boolean))].sort()

  const syncScrollEdges = useCallback((): void => {
    const el = scrollRef.current
    if (!el) return
    const top = el.scrollTop > 1
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight > 1
    setHasTopScroll((prev) => (prev === top ? prev : top))
    setHasBottomOverflow((prev) => (prev === bottom ? prev : bottom))
  }, [])

  useLayoutEffect(() => {
    syncScrollEdges()
    const el = scrollRef.current
    const contentEl = contentRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(syncScrollEdges)
    ro.observe(el)
    if (contentEl) ro.observe(contentEl)
    return () => ro.disconnect()
  }, [syncScrollEdges, tab, more, fileQueue.length])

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

  const addTag = (): void => {
    const value = tagDraft.trim()
    if (!value || tags.length >= 30) return
    if (!tags.includes(value)) setTags((prev) => [...prev, value])
    setTagDraft('')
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
              !(event.metaKey || event.ctrlKey) || busy || !ready ||
              document.querySelector('[data-library-popover]')) return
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
        <div
          className={`relative z-10 shrink-0 px-6 pt-3 pb-2 transition-shadow duration-150 ${
            hasTopScroll ? 'shadow-[0_1px_0_var(--ae-sheet-hairline)]' : ''
          }`}
        >
          <SegmentedControl<CaptureTab>
            semantics="radio"
            fullWidth
            size="sm"
            ariaLabel="录入方式"
            value={tab}
            onChange={(next) => { if (!busy) setTab(next) }}
            options={CAPTURE_TABS.map(({ id, icon: Icon, label }) => ({
              value: id,
              label,
              icon: <Icon className="size-3.5" />,
              disabled: busy
            }))}
          />
        </div>

        <fieldset
          ref={scrollRef}
          onScroll={syncScrollEdges}
          disabled={busy}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-3"
        >
          <div ref={contentRef} className="space-y-4">
            {tab === 'url' && (
              <div className="space-y-2">
                <div className="ae-well h-11 px-3.5 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-[#225d4e]/25 dark:focus-within:ring-[#5cb89e]/30 transition-shadow">
                  <Link2 className="size-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
                  <input
                    data-autofocus
                    type="url"
                    maxLength={2048}
                    aria-label="网页链接"
                    className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[14px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                    placeholder="https://…"
                    value={url}
                    onChange={(event) => {
                      setUrl(event.target.value)
                      setPreview(null)
                      setPreviewError(false)
                    }}
                  />
                  {loadingPreview && (
                    <span className="inline-flex items-center gap-2 shrink-0" role="status" aria-label="正在抓取网页预览">
                      <Loader2 className="size-3.5 animate-spin text-zinc-400 dark:text-zinc-500" />
                      <button
                        type="button"
                        onClick={() => setSkip(true)}
                        className="text-[12px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors"
                      >
                        跳过
                      </button>
                    </span>
                  )}
                </div>

                {url.trim() && !validUrl && (
                  <p className="px-1 text-[12px] text-amber-700 dark:text-amber-300">
                    请输入完整的 HTTP 或 HTTPS 链接
                  </p>
                )}

                {skip && validUrl && (
                  <button
                    type="button"
                    onClick={() => setSkip(false)}
                    className="px-1 text-[12px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors"
                  >
                    抓取预览
                  </button>
                )}

                {!skip && preview?.status === 'ok' && (
                  <div className="flex items-center gap-2 px-1 text-[12.5px] min-w-0">
                    {preview.remoteImageUrl && (
                      <Image aria-label="网页含封面" className="size-3.5 shrink-0 text-[#225d4e] dark:text-[#5cb89e]" />
                    )}
                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">{preview.title}</span>
                    {preview.sourceName && (
                      <>
                        <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600 shrink-0">·</span>
                        <span className="shrink-0 text-[12px] text-zinc-500 dark:text-zinc-400">{preview.sourceName}</span>
                      </>
                    )}
                  </div>
                )}

                {!skip && (previewError || (preview && preview.status !== 'ok')) && (
                  <p className="px-1 text-[12px] text-amber-700 dark:text-amber-300">
                    {preview?.note || '网页暂时无法预览'}，可手动填写，并用 {pasteShortcut} 粘贴截图作封面。
                  </p>
                )}

                {imagePreview ? (
                  <div className="ae-well flex items-center gap-2.5 p-2">
                    <img src={imagePreview} alt="网页封面预览" referrerPolicy="no-referrer" className="h-14 max-w-36 rounded-lg object-contain" />
                    <span className="flex-1 text-[12.5px] text-zinc-600 dark:text-zinc-300">自定义网页封面</span>
                    <button type="button" aria-label="移除封面" className={ICON_BUTTON} onClick={() => setCoverFile(undefined)}>
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <p className="px-1 text-[11.5px] text-zinc-400 dark:text-zinc-500">
                    {pasteShortcut} 粘贴截图作封面
                  </p>
                )}
              </div>
            )}

            {tab === 'file' && (
              <div className="space-y-2.5">
                <div
                  className={`flex flex-col items-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed p-6 text-center text-[12.5px] transition-colors ${
                    draggingFiles
                      ? 'border-[#225d4e]/50 bg-[#225d4e]/[0.05] text-[#225d4e] dark:border-[#5cb89e]/50 dark:bg-[#5cb89e]/[0.08] dark:text-[#5cb89e]'
                      : 'border-black/[0.12] dark:border-white/[0.14] bg-transparent text-zinc-500 dark:text-zinc-400'
                  }`}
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
                  <Upload className="size-5 opacity-70" />
                  <span>拖拽图片或文档到这里</span>
                  <button type="button" className={SHEET_BTN_SECONDARY} onClick={() => fileInput.current?.click()}>
                    选择本地文件…
                  </button>
                  <input
                    ref={fileInput} type="file" multiple accept={LIBRARY_FILE_ACCEPT} hidden
                    onChange={(event) => {
                      if (event.target.files) queueFiles(event.target.files)
                      event.target.value = ''
                    }}
                  />
                </div>
                {fileQueue.length > 0 && (
                  <ul className="ae-well max-h-36 overflow-y-auto" aria-label="待归档文件">
                    {fileQueue.map(({ path, name, file }) => (
                      <li key={path} className="ae-hairline-inset flex items-center gap-2.5 px-3 py-1.5 text-[12.5px]">
                        <QueuedFilePreview file={file} />
                        <span className="flex-1 truncate text-zinc-800 dark:text-zinc-200" title={name}>{name}</span>
                        <button
                          type="button"
                          className={ICON_BUTTON}
                          aria-label={`从队列移除 ${name}`}
                          onClick={() => setFileQueue((queue) => queue.filter((item) => item.path !== path))}
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {tab === 'image' && (
              <div
                data-paste-scope="local"
                className="flex flex-col items-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed border-black/[0.12] dark:border-white/[0.14] bg-transparent p-6 text-center"
              >
                {imagePreview
                  ? <img src={imagePreview} alt="剪贴板图片预览" referrerPolicy="no-referrer" className="mx-auto max-h-44 rounded-lg object-contain" />
                  : <ClipboardPaste className="size-6 text-zinc-400 dark:text-zinc-500" />}
                <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">{pasteShortcut} 粘贴图片预览</p>
                <button type="button" className={SHEET_BTN_SECONDARY} onClick={() => void finish(true)}>
                  读取剪贴板图片并收录
                </button>
              </div>
            )}

            {tab === 'note' && (
              <div className="space-y-2.5">
                <textarea
                  data-autofocus
                  aria-label="灵感正文"
                  className="ae-well w-full border-0 px-3.5 py-3 text-[13px] leading-[1.65] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 resize-y min-h-[112px] outline-none focus:ring-2 focus:ring-[#225d4e]/25 dark:focus:ring-[#5cb89e]/30"
                  rows={5}
                  maxLength={2000}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="记下一个空间构想、观察或值得借鉴的做法…"
                />
                <ColorPicker value={color} onChange={setColor} />
              </div>
            )}

            <GroupedSection>
              {tab !== 'file' && (
                <GroupedRow label="标题" htmlFor="add-asset-title">
                  <input
                    id="add-asset-title"
                    className={`${INLINE_INPUT} w-full`}
                    maxLength={200}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={tab === 'url' ? preview?.title || '自动取网页标题' : tab === 'note' ? '默认取正文首行' : '剪贴板图片'}
                  />
                </GroupedRow>
              )}

              {tab === 'url' && (
                <>
                  <GroupedRow label="来源名" htmlFor="add-asset-source">
                    <input
                      id="add-asset-source"
                      className={`${INLINE_INPUT} w-full`}
                      maxLength={80}
                      value={sourceName}
                      onChange={(event) => setSourceName(event.target.value)}
                      placeholder={preview?.sourceName || '网站名称'}
                    />
                  </GroupedRow>
                  <GroupedRow label="摘要" htmlFor="add-asset-desc" align="start">
                    <textarea
                      id="add-asset-desc"
                      rows={2}
                      maxLength={2000}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder={preview?.description || '可选'}
                      className="w-full bg-transparent border-0 outline-none resize-none text-left text-[13px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 rounded-[6px] px-1.5 py-0.5 -mx-1.5 focus:bg-black/[0.04] dark:focus:bg-white/[0.06] focus:ring-2 focus:ring-[#225d4e]/25 dark:focus:ring-[#5cb89e]/30 transition-[background-color,box-shadow] duration-150"
                    />
                  </GroupedRow>
                </>
              )}

              <GroupedRow label="分类" htmlFor="add-asset-category">
                <SelectChevron className="max-w-full">
                  <select
                    id="add-asset-category"
                    className={INLINE_SELECT}
                    value={category}
                    onChange={(event) => setCategory(event.target.value as LibraryCategory)}
                  >
                    <CategoryOptions />
                  </select>
                </SelectChevron>
              </GroupedRow>

              <GroupedRow label="品牌" htmlFor="add-asset-brand">
                <input
                  id="add-asset-brand"
                  className={`${INLINE_INPUT} w-full`}
                  value={brandName}
                  maxLength={120}
                  list={brandListId}
                  placeholder="案例本身的品牌"
                  onChange={(event) => setBrandName(event.target.value)}
                />
                <datalist id={brandListId}>{brands.map((brand) => <option key={brand} value={brand} />)}</datalist>
              </GroupedRow>

              <GroupedRow label="标签" htmlFor="add-asset-tag" align="start">
                <div className="flex flex-wrap items-center gap-1.5">
                  {tags.map((tag, index) => (
                    <span key={`${index}-${tag}`} className={CHIP}>
                      <span className="truncate max-w-36">{tag}</span>
                      <button
                        type="button"
                        aria-label={`移除 ${tag}`}
                        onClick={() => setTags((prev) => prev.filter((_, position) => position !== index))}
                        className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                  {tags.length < 30 && (
                    <input
                      id="add-asset-tag"
                      value={tagDraft}
                      maxLength={40}
                      placeholder={tags.length ? '继续添加…' : '回车添加标签'}
                      onChange={(event) => setTagDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return
                        event.preventDefault()
                        addTag()
                      }}
                      className="min-w-[96px] flex-1 bg-transparent border-0 outline-none text-left text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 rounded-[6px] px-1.5 py-0.5 -mx-1.5 focus:bg-black/[0.04] dark:focus:bg-white/[0.06] focus:ring-2 focus:ring-[#225d4e]/25 dark:focus:ring-[#5cb89e]/30"
                    />
                  )}
                </div>
              </GroupedRow>
            </GroupedSection>

            <Disclosure
              label="更多关联与批注"
              hint={
                linkedClientIds.length + linkedProjectIds.length > 0
                  ? `${linkedClientIds.length + linkedProjectIds.length} 项`
                  : undefined
              }
              open={more}
              onOpenChange={setMore}
            >
              <GroupedSection>
                <div className="ae-hairline-inset px-3.5 py-2.5">
                  <RelationPillPicker label="关联客户大脑" options={clients} value={linkedClientIds} onChange={setLinkedClientIds} />
                </div>
                <div className="ae-hairline-inset px-3.5 py-2.5">
                  <RelationPillPicker label="关联项目" options={projects} value={linkedProjectIds} onChange={setLinkedProjectIds} />
                </div>
                <GroupedRow label="核心批注" htmlFor="add-asset-notes" align="start">
                  <textarea
                    id="add-asset-notes"
                    rows={2}
                    maxLength={20000}
                    value={summaryNotes}
                    onChange={(event) => setSummaryNotes(event.target.value)}
                    placeholder="值得记住的亮点或限制"
                    className="w-full bg-transparent border-0 outline-none resize-none text-left text-[13px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 rounded-[6px] px-1.5 py-0.5 -mx-1.5 focus:bg-black/[0.04] dark:focus:bg-white/[0.06] focus:ring-2 focus:ring-[#225d4e]/25 dark:focus:ring-[#5cb89e]/30"
                  />
                </GroupedRow>
              </GroupedSection>
            </Disclosure>
          </div>
        </fieldset>

        <footer
          className={`relative z-10 shrink-0 px-6 pt-2 pb-5 flex items-center justify-end gap-2 transition-shadow duration-150 ${
            hasBottomOverflow ? 'shadow-[0_-1px_0_var(--ae-sheet-hairline)]' : ''
          }`}
        >
          <div className="mr-auto inline-flex items-center gap-1.5 text-[11.5px] text-zinc-400 dark:text-zinc-500">
            <kbd className={SHEET_KBD}>{shortcut(platform, '↵')}</kbd>
            <span>收录</span>
          </div>
          <button type="button" className={SHEET_BTN_SECONDARY} disabled={busy} onClick={onClose}>取消</button>
          <button type="submit" className={SHEET_BTN_PRIMARY} disabled={busy || !ready}>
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
