import React, { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  ClipboardPaste,
  ExternalLink,
  FileUp,
  Globe,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Plus,
  Star,
  Trash2,
  X
} from 'lucide-react'
import type {
  ClientCaseEventType,
  ClientCaseOwnership,
  ClientPastCase,
  LibraryItem,
  Project
} from '@shared/types'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { shortcut } from '../../components/ui/shortcut'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { AssetCover } from '../library/AssetMedia'
import { imageBytes, notifyError, pastedImage } from '../library/capture'
import {
  CASE_EVENT_TYPE_LABELS,
  CASE_OWNERSHIP_META,
  CLIENT_BTN_GHOST,
  CLIENT_BTN_PRIMARY,
  CLIENT_BTN_SECONDARY,
  CLIENT_DIVIDER,
  CLIENT_INPUT,
  CLIENT_TEXTAREA
} from './clientConstants'
import { ClientBulletListEditor, ClientChipEditor } from './ClientChipEditor'

interface Props {
  open: boolean
  initialCase: ClientPastCase | null
  isNew: boolean
  clientProjects: Project[]
  clientAssets: LibraryItem[]
  newlyLinkedAsset?: { id: string; seq: number } | null
  onClose: () => void
  onSave: (entry: ClientPastCase) => void
  onDelete?: (caseId: string) => void
  onRequestAddAsset: () => void
}

export const ClientCaseDrawer: React.FC<Props> = ({
  open,
  initialCase,
  isNew,
  clientProjects,
  clientAssets,
  newlyLinkedAsset,
  onClose,
  onSave,
  onDelete,
  onRequestAddAsset
}) => {
  const { notify, openLibrary, selectProject, platform } = useWorkspaceStore()
  const pasteShortcut = shortcut(platform, 'V')
  const [draft, setDraft] = useState<ClientPastCase | null>(null)
  const [fetchingUrl, setFetchingUrl] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [draggingCover, setDraggingCover] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const confirmTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setDraft(initialCase ? structuredClone(initialCase) : null)
    setPreviewOpen(false)
    setConfirmDelete(false)
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
  }, [initialCase, open])

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!newlyLinkedAsset?.id) return
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            linkedLibraryItemIds: [
              ...new Set([...prev.linkedLibraryItemIds, newlyLinkedAsset.id])
            ]
          }
        : prev
    )
  }, [newlyLinkedAsset])

  useEffect(() => {
    if (!previewOpen) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setPreviewOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [previewOpen])

  const patch = (partial: Partial<ClientPastCase>): void => {
    setDraft((prev) => (prev ? { ...prev, ...partial } : prev))
  }

  const handleFetchUrl = async (): Promise<void> => {
    if (!draft?.sourceUrl.trim() || fetchingUrl) return
    setFetchingUrl(true)
    try {
      const res = await window.aeStudio.fetchClientCaseUrl(draft.sourceUrl.trim())
      setDraft((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          title: prev.title.trim() ? prev.title : res.preview.title || prev.title,
          themeAndConcept: prev.themeAndConcept.trim()
            ? prev.themeAndConcept
            : res.preview.description || prev.themeAndConcept,
          agencyName:
            prev.agencyName.trim() || prev.ownership !== 'external'
              ? prev.agencyName
              : res.preview.sourceName || prev.agencyName,
          coverFileName: res.coverFileName || prev.coverFileName,
          localAssetUrl: res.localAssetUrl || prev.localAssetUrl,
          localImagePath: res.localImagePath || prev.localImagePath
        }
      })
      notify(
        res.preview.status === 'ok'
          ? res.coverFileName
            ? '已抓取案例标题、摘要与封面图'
            : '已抓取案例标题与摘要'
          : res.preview.note || '已保留链接，可手动补充或粘贴截图作为封面',
        res.preview.status === 'ok' ? 'success' : 'info'
      )
    } catch (error) {
      notifyError(error, '抓取案例链接失败')
    } finally {
      setFetchingUrl(false)
    }
  }

  const handlePickCover = async (): Promise<void> => {
    if (uploadingCover) return
    setUploadingCover(true)
    try {
      const res = await window.aeStudio.pickClientCaseCover()
      if (!res.canceled && res.coverFileName) {
        patch({
          coverFileName: res.coverFileName,
          localAssetUrl: res.localAssetUrl || '',
          localImagePath: res.localImagePath || ''
        })
        notify('案例封面图已更新', 'success')
      }
    } catch (error) {
      notifyError(error, '无法上传封面图')
    } finally {
      setUploadingCover(false)
    }
  }

  const handleSaveCoverBytes = async (file?: File): Promise<void> => {
    if (uploadingCover) return
    setUploadingCover(true)
    try {
      const res = await window.aeStudio.saveClientCaseCoverBytes(
        file ? { mode: 'bytes', bytes: await imageBytes(file) } : { mode: 'native' }
      )
      if (!res.canceled && res.coverFileName) {
        patch({
          coverFileName: res.coverFileName,
          localAssetUrl: res.localAssetUrl || '',
          localImagePath: res.localImagePath || ''
        })
        notify('已粘贴案例封面图', 'success')
      }
    } catch (error) {
      notifyError(error, '剪贴板无有效图片或上传失败')
    } finally {
      setUploadingCover(false)
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>): void => {
    const file = pastedImage(e.clipboardData)
    if (!file) return
    e.preventDefault()
    e.stopPropagation()
    void handleSaveCoverBytes(file)
  }

  const handleDropCover = (e: DragEvent<HTMLDivElement>): void => {
    e.preventDefault()
    e.stopPropagation()
    setDraggingCover(false)
    const file =
      pastedImage(e.dataTransfer) ??
      Array.from(e.dataTransfer.files).find(({ name }) => /\.(png|jpe?g|webp|gif)$/i.test(name))
    if (file) void handleSaveCoverBytes(file)
    else notify('请拖入 PNG / JPEG / WebP 图片作为封面', 'info')
  }

  const toggleLinkedAsset = (assetId: string): void => {
    if (!draft) return
    const exists = draft.linkedLibraryItemIds.includes(assetId)
    patch({
      linkedLibraryItemIds: exists
        ? draft.linkedLibraryItemIds.filter((id) => id !== assetId)
        : [...draft.linkedLibraryItemIds, assetId]
    })
  }

  const handleSubmit = (): void => {
    if (!draft || !draft.title.trim()) {
      notify('请填写案例名称', 'error')
      return
    }
    const now = new Date().toISOString()
    onSave({
      ...draft,
      title: draft.title.trim(),
      updatedAt: now,
      createdAt: draft.createdAt || now
    })
  }

  const hasCover = Boolean(draft?.localAssetUrl)

  return (
    <>
      <SlideOverDrawer
        open={open && Boolean(draft)}
        title={isNew ? '录入过往案例' : draft?.title || '案例复盘详情'}
        subtitle={draft ? CASE_OWNERSHIP_META[draft.ownership].label : undefined}
        widthClass="w-[620px]"
        onClose={onClose}
        headerActions={
          !isNew && draft && onDelete ? (
            <button
              type="button"
              onClick={() => {
                if (!confirmDelete) {
                  setConfirmDelete(true)
                  if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current)
                  confirmTimerRef.current = window.setTimeout(() => {
                    setConfirmDelete(false)
                    confirmTimerRef.current = null
                  }, 3000)
                  return
                }
                setConfirmDelete(false)
                onDelete(draft.id)
              }}
              title={confirmDelete ? '再点一次确认删除' : '删除案例'}
              aria-label={confirmDelete ? '再点一次确认删除案例' : '删除案例'}
              className={`ae-press h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11.5px] transition-colors ${
                confirmDelete
                  ? 'bg-rose-500/[0.12] text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-500/40 font-medium'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {confirmDelete && <span>确认删除</span>}
            </button>
          ) : undefined
        }
        footer={
          draft && (
            <>
              <button type="button" onClick={onClose} className={CLIENT_BTN_GHOST}>
                取消
              </button>
              <button
                type="button"
                disabled={!draft.title.trim()}
                onClick={handleSubmit}
                className={CLIENT_BTN_PRIMARY}
              >
                {isNew ? '保存案例' : '更新案例'}
              </button>
            </>
          )
        }
      >
        {draft && (
          <div className="space-y-5 selectable" onPaste={handlePaste}>
            {/* Ownership Selector */}
            <div className="space-y-1.5">
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                案例归属（用于全局分析区分我方经验与别家打法）
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['ours', 'external', 'inhouse'] as ClientCaseOwnership[]).map((owner) => {
                  const meta = CASE_OWNERSHIP_META[owner]
                  const active = draft.ownership === owner
                  return (
                    <button
                      key={owner}
                      type="button"
                      onClick={() =>
                        patch({
                          ownership: owner,
                          agencyName:
                            owner === 'ours' && !draft.agencyName
                              ? '我方团队'
                              : owner === 'inhouse' && !draft.agencyName
                                ? '品牌市场部'
                                : owner === 'external' &&
                                    (draft.agencyName === '我方团队' ||
                                      draft.agencyName === '品牌市场部')
                                  ? ''
                                  : draft.agencyName
                        })
                      }
                      className={`ae-press px-3 py-2 rounded-lg border text-left transition-colors ${
                        active
                          ? 'border-[#225d4e] bg-[#225d4e]/[0.07] dark:border-emerald-400 dark:bg-emerald-500/12'
                          : 'border-black/[0.09] dark:border-white/[0.1] hover:bg-black/[0.025] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100">
                        {meta.label}
                      </div>
                      <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">
                        {owner === 'ours'
                          ? '我方承接交付'
                          : owner === 'external'
                            ? '友商 / 公开案例'
                            : '品牌方自办活动'}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Quick URL Clipper */}
            <div className="space-y-1.5">
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                公开案例链接（支持小红书 / 数英 / ArchDaily / 公众号自动抓取信息与封面）
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Globe className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={draft.sourceUrl}
                    onChange={(e) => patch({ sourceUrl: e.target.value })}
                    placeholder="https://… 粘贴案例链接后点击抓取"
                    className={`${CLIENT_INPUT} w-full pl-8`}
                  />
                </div>
                <button
                  type="button"
                  disabled={!draft.sourceUrl.trim() || fetchingUrl}
                  onClick={() => void handleFetchUrl()}
                  className={`${CLIENT_BTN_SECONDARY} shrink-0 h-[31px]`}
                >
                  {fetchingUrl ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Globe className="w-3.5 h-3.5" />
                  )}
                  {fetchingUrl ? '抓取中…' : '抓取预览'}
                </button>
                {draft.sourceUrl && /^https?:\/\//i.test(draft.sourceUrl) && (
                  <button
                    type="button"
                    onClick={() => void window.aeStudio.openExternal(draft.sourceUrl)}
                    title="在浏览器中打开"
                    className="h-[31px] w-[31px] rounded-lg border border-black/[0.09] dark:border-white/[0.11] flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Cover Image Upload / Drag / Paste */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                  现场实拍 / 案例主图（支持拖拽或 {pasteShortcut} 粘贴截图）
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => void handlePickCover()}
                    className="text-[11.5px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                  >
                    <FileUp className="w-3 h-3" />
                    上传图片
                  </button>
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => void handleSaveCoverBytes()}
                    className="text-[11.5px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    粘贴截图
                  </button>
                </div>
              </div>
              <div
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes('Files')) return
                  e.preventDefault()
                  setDraggingCover(true)
                }}
                onDragLeave={() => setDraggingCover(false)}
                onDrop={handleDropCover}
                className={`relative rounded-lg border overflow-hidden transition-colors ${
                  draggingCover
                    ? 'border-[#225d4e] bg-[#225d4e]/[0.08]'
                    : 'border-black/[0.09] dark:border-white/[0.1] bg-zinc-50/70 dark:bg-[#141518]'
                }`}
              >
                {hasCover ? (
                  <div className="group relative h-44 w-full">
                    <img
                      src={draft.localAssetUrl}
                      alt={draft.title}
                      className="w-full h-full object-cover cursor-zoom-in"
                      onClick={() => setPreviewOpen(true)}
                    />
                    <div className="absolute right-2 bottom-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => setPreviewOpen(true)}
                        className="px-2 py-1 rounded-md bg-black/70 text-white text-[11px] inline-flex items-center gap-1"
                      >
                        <Maximize2 className="w-3 h-3" />
                        大图
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patch({ coverFileName: '', localAssetUrl: '', localImagePath: '' })
                        }
                        className="px-2 py-1 rounded-md bg-black/70 text-white text-[11px] inline-flex items-center gap-1 hover:bg-rose-600"
                      >
                        <X className="w-3 h-3" />
                        移除
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="h-24 flex flex-col items-center justify-center gap-1 text-[12px] text-zinc-500 dark:text-zinc-400">
                    <ImageIcon className="w-4 h-4 opacity-60" />
                    <span>拖入案例主图、点击上方上传，或直接 {pasteShortcut} 粘贴截图</span>
                  </div>
                )}
              </div>
            </div>

            {/* Core Metadata */}
            <div className={`pt-4 border-t ${CLIENT_DIVIDER} space-y-3`}>
              <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_180px] gap-3">
                <Field label="案例名称 *">
                  <input
                    data-autofocus
                    value={draft.title}
                    onChange={(e) => patch({ title: e.target.value })}
                    placeholder="例如：2026 夏季「松林盲盒局」成都太古里快闪"
                    className={`${CLIENT_INPUT} w-full font-medium`}
                  />
                </Field>
                <Field label={draft.ownership === 'external' ? '承接代理商 / 友商' : '执行团队'}>
                  <input
                    value={draft.agencyName}
                    onChange={(e) => patch({ agencyName: e.target.value })}
                    placeholder={
                      draft.ownership === 'external' ? '如：XX 创意热店 / 未知' : '我方团队'
                    }
                    className={`${CLIENT_INPUT} w-full`}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <Field label="活动类型">
                  <select
                    value={draft.eventType}
                    onChange={(e) => patch({ eventType: e.target.value as ClientCaseEventType })}
                    className={`${CLIENT_INPUT} w-full`}
                  >
                    {(['popup', 'roadshow', 'booth', 'other'] as const).map((t) => (
                      <option key={t} value={t}>
                        {CASE_EVENT_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="举办时间">
                  <input
                    value={draft.date}
                    onChange={(e) => patch({ date: e.target.value })}
                    placeholder="2026-08"
                    className={`${CLIENT_INPUT} w-full tabular-nums`}
                  />
                </Field>
                <Field label="城市">
                  <input
                    value={draft.city}
                    onChange={(e) => patch({ city: e.target.value })}
                    placeholder="上海 / 成都"
                    className={`${CLIENT_INPUT} w-full`}
                  />
                </Field>
                <Field label="面积 (㎡)">
                  <input
                    type="number"
                    min={0}
                    value={draft.areaSqm ?? ''}
                    onChange={(e) =>
                      patch({
                        areaSqm: e.target.value ? Math.max(0, Number(e.target.value)) : undefined
                      })
                    }
                    placeholder="45"
                    className={`${CLIENT_INPUT} w-full tabular-nums`}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Field label="场地 / 商圈">
                  <input
                    value={draft.venue}
                    onChange={(e) => patch({ venue: e.target.value })}
                    placeholder="如：静安嘉里中庭"
                    className={`${CLIENT_INPUT} w-full`}
                  />
                </Field>
                <Field label="预算范围（实付或估算）">
                  <input
                    value={draft.budgetRange}
                    onChange={(e) => patch({ budgetRange: e.target.value })}
                    placeholder="如：30–35 万"
                    className={`${CLIENT_INPUT} w-full tabular-nums`}
                  />
                </Field>
                <Field label="综合口碑评分">
                  <div className="h-[31px] flex items-center gap-1 px-2 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-zinc-50/70 dark:bg-[#141518]">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => patch({ rating: draft.rating === star ? undefined : star })}
                        aria-label={`${star} 星`}
                        className="ae-press p-0.5 text-zinc-300 dark:text-zinc-600 hover:text-amber-500 transition-colors"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            (draft.rating || 0) >= star
                              ? 'fill-amber-400 text-amber-500'
                              : ''
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ml-auto text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {draft.rating ? `${draft.rating}/5` : '未评'}
                    </span>
                  </div>
                </Field>
              </div>

              {draft.ownership === 'ours' && clientProjects.length > 0 && (
                <Field label="关联工作空间项目（可选）">
                  <div className="flex items-center gap-2">
                    <select
                      value={draft.linkedProjectId || ''}
                      onChange={(e) => patch({ linkedProjectId: e.target.value || undefined })}
                      className={`${CLIENT_INPUT} flex-1`}
                    >
                      <option value="">不关联</option>
                      {clientProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    {draft.linkedProjectId && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose()
                          selectProject(draft.linkedProjectId!)
                        }}
                        className={`${CLIENT_BTN_SECONDARY} shrink-0 h-[31px]`}
                      >
                        打开项目
                      </button>
                    )}
                  </div>
                </Field>
              )}
            </div>

            {/* Concept & Review Analysis */}
            <div className={`pt-4 border-t ${CLIENT_DIVIDER} space-y-4`}>
              <Field label="核心主题、空间概念与视觉玩法">
                <textarea
                  rows={3}
                  value={draft.themeAndConcept}
                  onChange={(e) => patch({ themeAndConcept: e.target.value })}
                  placeholder="描述核心创意概念、造型材质、互动装置和动线结构…"
                  className={`${CLIENT_TEXTAREA} w-full`}
                />
              </Field>

              <Field label="亮点与成功之处（值得延续或借鉴）">
                <ClientBulletListEditor
                  values={draft.highlights}
                  onChange={(highlights) => patch({ highlights })}
                  placeholder="输入亮点后按回车添加…"
                  addLabel="添加"
                  accent="emerald"
                />
              </Field>

              <Field label="踩坑教训 / 不足之处（客户吐槽或雷区预警）">
                <ClientBulletListEditor
                  values={draft.weaknesses}
                  onChange={(weaknesses) => patch({ weaknesses })}
                  placeholder="输入不足/翻车点后按回车添加…"
                  addLabel="添加"
                  accent="amber"
                />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="实际数据与效果指标">
                  <textarea
                    rows={2}
                    value={draft.outcomeMetrics}
                    onChange={(e) => patch({ outcomeMetrics: e.target.value })}
                    placeholder="如：小红书笔记数、留资人数、人流与转化…"
                    className={`${CLIENT_TEXTAREA} w-full`}
                  />
                </Field>
                <Field label="客户 / 老板内部真实反馈">
                  <textarea
                    rows={2}
                    value={draft.clientFeedback}
                    onChange={(e) => patch({ clientFeedback: e.target.value })}
                    placeholder="客户满意什么、对哪里不满、换代理原因…"
                    className={`${CLIENT_TEXTAREA} w-full`}
                  />
                </Field>
              </div>

              <Field label="给下次提案的策略启示（Takeaways）">
                <textarea
                  rows={2}
                  value={draft.takeawaysForUs}
                  onChange={(e) => patch({ takeawaysForUs: e.target.value })}
                  placeholder="下次提案如何避开雷同、针对性补齐短板或拿下更高预算…"
                  className={`${CLIENT_TEXTAREA} w-full`}
                />
              </Field>

              <Field label="标签">
                <ClientChipEditor
                  values={draft.tags}
                  onChange={(tags) => patch({ tags })}
                  placeholder="输入标签按回车…"
                  suggestions={['高出片', '高转化', '调性翻车', '超预算', '可复用', '动线拥堵']}
                />
              </Field>
            </div>

            {/* Linked Library Assets */}
            <div className={`pt-4 border-t ${CLIENT_DIVIDER} space-y-2.5`}>
              <div className="flex items-center justify-between">
                <label className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                  关联结案文件 / 现场图资产 ({draft.linkedLibraryItemIds.length})
                </label>
                <button
                  type="button"
                  onClick={onRequestAddAsset}
                  className="text-[11.5px] text-[#225d4e] dark:text-emerald-300 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  上传案例文件/图片
                </button>
              </div>

              {clientAssets.length === 0 ? (
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                  该客户暂无关联资产，可点击上方上传结案 PPT、PDF 或现场照片
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
                  {clientAssets.map((item) => {
                    const selected = draft.linkedLibraryItemIds.includes(item.id)
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-2 p-1.5 rounded-lg border text-left transition-colors ${
                          selected
                            ? 'border-[#225d4e]/50 bg-[#225d4e]/[0.07] dark:border-emerald-400/50 dark:bg-emerald-500/12'
                            : 'border-black/[0.07] dark:border-white/[0.08] hover:bg-black/[0.025] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleLinkedAsset(item.id)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          <span className="w-7 h-7 rounded overflow-hidden shrink-0">
                            <AssetCover item={item} compact />
                          </span>
                          <span className="text-[12px] truncate text-zinc-800 dark:text-zinc-200">
                            {item.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openLibrary({ assetId: item.id, scope: 'library' })}
                          title="在资产库查看"
                          className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 shrink-0"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Simple Lightbox Preview for Case Cover */}
      {previewOpen &&
        draft?.localAssetUrl &&
        createPortal(
          <div
            data-modal-overlay
            className="ae-scrim-in fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-6"
            onClick={() => setPreviewOpen(false)}
          >
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              aria-label="关闭大图"
              className="ae-press absolute top-4 right-4 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={draft.localAssetUrl}
              alt={draft.title}
              onClick={(e) => e.stopPropagation()}
              className="ae-dialog-in max-w-[92vw] max-h-[88vh] rounded-lg object-contain"
            />
          </div>,
          document.body
        )}
    </>
  )
}

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="space-y-1">
    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">{label}</label>
    {children}
  </div>
)
