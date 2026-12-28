import React, { useMemo, useState } from 'react'
import {
  ArrowRight,
  BookmarkPlus,
  ExternalLink,
  FilePlus,
  Image,
  Link2,
  Plus,
  Star,
  StickyNote,
  Swords,
  Trash2,
  Unlink
} from 'lucide-react'
import type {
  ClientCompetitor,
  ClientProfile,
  ClientReferenceLink,
  ClientReferenceLinkCategory,
  LibraryItem,
  LibraryItemKind
} from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import type { CaptureTab } from '../library/AddAssetModal'
import { openAssetFile, openAssetSource } from '../library/assetActions'
import { AssetCover, KindBadge } from '../library/AssetMedia'
import {
  CLIENT_BTN_GHOST,
  CLIENT_BTN_SECONDARY,
  CLIENT_DIVIDER,
  CLIENT_INPUT,
  REF_LINK_CATEGORY_LABELS
} from './clientConstants'

interface Props {
  draft: ClientProfile
  clientAssets: LibraryItem[]
  allLibraryItems: LibraryItem[]
  onUpdate: (
    updater: Partial<ClientProfile> | ((prev: ClientProfile) => ClientProfile),
    immediate?: boolean
  ) => void
  onCaptureAsset: (tab: CaptureTab, initialUrl?: string) => void
}

export const ClientReferencesTab: React.FC<Props> = ({
  draft,
  clientAssets,
  allLibraryItems,
  onUpdate,
  onCaptureAsset
}) => {
  const { openLibrary, saveLibraryItem, notify } = useWorkspaceStore()

  // New Reference Link form state
  const [linkTitle, setLinkTitle] = useState('')
  const [linkCat, setLinkCat] = useState<ClientReferenceLinkCategory>('vi')
  const [linkUrl, setLinkUrl] = useState('')
  const [linkNote, setLinkNote] = useState('')

  // New Competitor form state
  const [compName, setCompName] = useState('')
  const [compPos, setCompPos] = useState('')
  const [compNote, setCompNote] = useState('')

  // Asset Library filter & existing asset picker
  const [assetKind, setAssetKind] = useState<LibraryItemKind | 'all'>('all')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerQuery, setPickerQuery] = useState('')

  const filteredAssets = useMemo(
    () => clientAssets.filter((item) => assetKind === 'all' || item.kind === assetKind),
    [clientAssets, assetKind]
  )

  const unlinkedLibraryItems = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase()
    return allLibraryItems.filter((item) => {
      if (item.linkedClientIds.includes(draft.id)) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.brandName.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [allLibraryItems, draft.id, pickerQuery])

  const handleAddRefLink = (): void => {
    if (!linkTitle.trim() && !linkUrl.trim()) return
    const next: ClientReferenceLink = {
      id: `rl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: linkTitle.trim() || linkUrl.trim(),
      category: linkCat,
      url: linkUrl.trim(),
      note: linkNote.trim(),
      addedAt: new Date().toISOString()
    }
    onUpdate({ referenceLinks: [next, ...draft.referenceLinks] }, true)
    setLinkTitle('')
    setLinkUrl('')
    setLinkNote('')
  }

  const handleAddCompetitor = (): void => {
    if (!compName.trim()) return
    const next: ClientCompetitor = {
      id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: compName.trim(),
      positioning: compPos.trim(),
      note: compNote.trim()
    }
    onUpdate({ competitors: [...draft.competitors, next] }, true)
    setCompName('')
    setCompPos('')
    setCompNote('')
  }

  const handleLinkExistingAsset = async (item: LibraryItem): Promise<void> => {
    await saveLibraryItem({
      id: item.id,
      linkedClientIds: [...new Set([...item.linkedClientIds, draft.id])]
    })
    notify(`已将「${item.title}」关联至 ${draft.name}`, 'success')
  }

  const handleUnlinkAsset = async (item: LibraryItem): Promise<void> => {
    await saveLibraryItem({
      id: item.id,
      linkedClientIds: item.linkedClientIds.filter((id) => id !== draft.id)
    })
    notify(`已取消关联「${item.title}」`, 'info')
  }

  return (
    <div className="max-w-[1120px] mx-auto px-6 py-7 space-y-9">
      {/* ==================== SECTION 1: LINKED REFERENCE ASSETS (FILES / VI / IMAGES / WEB CLIPS) ==================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              品牌参考文档与视觉资产 ({clientAssets.length})
            </h3>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[11.5px]">
              {(
                [
                  ['all', '全部'],
                  ['document', '文档'],
                  ['image', '图片'],
                  ['web_link', '网页'],
                  ['note', '笔记']
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setAssetKind(kind)}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    assetKind === kind
                      ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCaptureAsset('file')}
              className={CLIENT_BTN_SECONDARY}
            >
              <FilePlus className="w-3.5 h-3.5" />
              上传 VI / 文档
            </button>
            <button
              type="button"
              onClick={() => onCaptureAsset('url')}
              className={CLIENT_BTN_SECONDARY}
            >
              <Link2 className="w-3.5 h-3.5" />
              剪藏网页
            </button>
            <button
              type="button"
              onClick={() => onCaptureAsset('image')}
              className={CLIENT_BTN_SECONDARY}
            >
              <Image className="w-3.5 h-3.5" />
              粘贴参考图
            </button>
            <button
              type="button"
              onClick={() => onCaptureAsset('note')}
              className={CLIENT_BTN_SECONDARY}
            >
              <StickyNote className="w-3.5 h-3.5" />
              记一条笔记
            </button>
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className={CLIENT_BTN_GHOST}
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              关联已有资产
            </button>
            {clientAssets.length > 0 && (
              <button
                type="button"
                onClick={() => openLibrary({ clientId: draft.id, scope: 'library' })}
                className={`${CLIENT_BTN_GHOST} text-[#225d4e] dark:text-emerald-300`}
              >
                资产库视图
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Inline Picker for Existing Unlinked Library Assets */}
        {pickerOpen && (
          <div className={`rounded-xl border ${CLIENT_DIVIDER} bg-white dark:bg-[#17181B] p-3.5 space-y-2.5`}>
            <div className="flex items-center justify-between gap-2">
              <input
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="从现有个人资产库搜索并关联到此客户…"
                className={`${CLIENT_INPUT} flex-1 h-8 py-0`}
              />
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className={CLIENT_BTN_GHOST}
              >
                收起
              </button>
            </div>
            {unlinkedLibraryItems.length === 0 ? (
              <p className="text-[12px] text-zinc-400 py-2">暂无可关联的其他资产</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                {unlinkedLibraryItems.slice(0, 18).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleLinkExistingAsset(item)}
                    className={`flex items-center gap-2.5 p-2 rounded-lg border ${CLIENT_DIVIDER} text-left hover:border-[#225d4e]/50 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors`}
                  >
                    <span className="w-8 h-8 rounded overflow-hidden shrink-0">
                      <AssetCover item={item} compact />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        {item.title}
                      </span>
                      <span className="block text-[10.5px] text-zinc-400 truncate">
                        {item.brandName || item.sourceName || item.kind}
                      </span>
                    </span>
                    <Plus className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Linked Assets Visual Grid */}
        {filteredAssets.length === 0 ? (
          <div className={`py-10 text-center border-y ${CLIENT_DIVIDER} text-[12.5px] text-zinc-400`}>
            {clientAssets.length === 0
              ? '暂无关联资产。上传品牌 VI 手册（PDF/PPTX）、过往结案文档或视觉参考图后，AI 拆解 Brief 与做品牌分析时会自动引用文档摘录。'
              : '当前分类下暂无关联资产'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredAssets.map((item) => (
              <div
                key={item.id}
                className={`group rounded-xl border ${CLIENT_DIVIDER} bg-white dark:bg-[#17181B] hover:border-[#225d4e]/45 overflow-hidden flex flex-col transition-colors`}
              >
                <button
                  type="button"
                  onClick={() => openLibrary({ clientId: draft.id, assetId: item.id, scope: 'library' })}
                  className={`h-28 w-full overflow-hidden border-b ${CLIENT_DIVIDER} text-left`}
                >
                  <AssetCover item={item} />
                </button>
                <div className="p-3 flex-1 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openLibrary({ clientId: draft.id, assetId: item.id, scope: 'library' })
                      }
                      className="text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100 hover:text-[#225d4e] dark:hover:text-emerald-300 text-left line-clamp-1 flex-1"
                    >
                      {item.title}
                    </button>
                    {item.isStarred && (
                      <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0 mt-0.5" />
                    )}
                  </div>

                  {(item.summaryNotes || item.extractedExcerpt || item.description) && (
                    <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                      {item.summaryNotes || item.description || item.extractedExcerpt}
                    </p>
                  )}

                  <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                    <KindBadge kind={item.kind} />
                    <div className="flex items-center gap-1">
                      {item.kind === 'document' && item.attachment && (
                        <button
                          type="button"
                          onClick={() => void openAssetFile(item)}
                          className="text-[11px] text-zinc-500 hover:text-[#225d4e] dark:hover:text-emerald-300 px-1.5 py-0.5 rounded hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                        >
                          打开原件
                        </button>
                      )}
                      {item.sourceUrl && /^https?:\/\//i.test(item.sourceUrl) && (
                        <button
                          type="button"
                          onClick={() => void openAssetSource(item.sourceUrl)}
                          title="打开来源链接"
                          className="p-1 text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleUnlinkAsset(item)}
                        title="取消与该客户关联"
                        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-rose-500 transition-opacity"
                      >
                        <Unlink className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ==================== SECTION 2: REFERENCE LINKS & QUICK NOTES ==================== */}
      <section className={`pt-7 border-t ${CLIENT_DIVIDER} space-y-3.5`}>
        <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
          参考资料条目与外部链接 ({draft.referenceLinks.length})
        </h3>

        {draft.referenceLinks.length > 0 && (
          <div className={`border-t ${CLIENT_DIVIDER} divide-y divide-black/[0.06] dark:divide-white/[0.07]`}>
            {draft.referenceLinks.map((rl) => (
              <div
                key={rl.id}
                className="group py-3 px-1 flex items-start justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.025] transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded border border-black/[0.08] dark:border-white/[0.1] text-[10.5px] text-zinc-500 dark:text-zinc-400 shrink-0">
                      {REF_LINK_CATEGORY_LABELS[rl.category]}
                    </span>
                    <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {rl.title}
                    </span>
                  </div>
                  {rl.note && (
                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      {rl.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {rl.url && /^https?:\/\//i.test(rl.url) && (
                    <>
                      <button
                        type="button"
                        onClick={() => onCaptureAsset('url', rl.url)}
                        title="剪藏到个人资产库"
                        className="text-[11px] px-2 py-1 rounded text-zinc-500 hover:text-[#225d4e] dark:hover:text-emerald-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                      >
                        转存资产库
                      </button>
                      <button
                        type="button"
                        onClick={() => void window.aeStudio.openExternal(rl.url)}
                        title="打开外链"
                        className="p-1.5 text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(
                        {
                          referenceLinks: draft.referenceLinks.filter((item) => item.id !== rl.id)
                        },
                        true
                      )
                    }
                    aria-label="删除参考条目"
                    className="opacity-0 group-hover:opacity-100 p-1.5 text-zinc-400 hover:text-rose-500 transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Quick Add Reference Link Row */}
        <div className="grid grid-cols-1 md:grid-cols-[120px_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 pt-1">
          <select
            value={linkCat}
            onChange={(e) => setLinkCat(e.target.value as ClientReferenceLinkCategory)}
            className={`${CLIENT_INPUT} h-8 py-0`}
          >
            {(['vi', 'brief', 'website', 'social', 'report', 'competitor', 'other'] as const).map(
              (cat) => (
                <option key={cat} value={cat}>
                  {REF_LINK_CATEGORY_LABELS[cat]}
                </option>
              )
            )}
          </select>
          <input
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
            placeholder="资料标题（如：2026 VI 手册要点 / 商场规范）"
            className={`${CLIENT_INPUT} h-8 py-0`}
          />
          <input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="链接（可选，https://…）"
            className={`${CLIENT_INPUT} h-8 py-0`}
          />
          <button
            type="button"
            disabled={!linkTitle.trim() && !linkUrl.trim()}
            onClick={handleAddRefLink}
            className={`${CLIENT_BTN_SECONDARY} h-8 py-0 justify-center`}
          >
            <Plus className="w-3.5 h-3.5" />
            添加资料
          </button>
        </div>
        <input
          value={linkNote}
          onChange={(e) => setLinkNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              handleAddRefLink()
            }
          }}
          placeholder="要点备忘（可选，例如色温规范、关键数据或查阅说明）…"
          className={`${CLIENT_INPUT} w-full h-8 py-0`}
        />
      </section>

      {/* ==================== SECTION 3: COMPETITORS & BENCHMARKS ==================== */}
      <section className={`pt-7 border-t ${CLIENT_DIVIDER} space-y-3.5`}>
        <div className="flex items-center gap-2">
          <Swords className="w-4 h-4 text-zinc-400 shrink-0" />
          <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
            主要竞品与对标品牌 ({draft.competitors.length})
          </h3>
        </div>

        {draft.competitors.length > 0 && (
          <div className={`border-t ${CLIENT_DIVIDER} divide-y divide-black/[0.06] dark:divide-white/[0.07]`}>
            {draft.competitors.map((comp, idx) => (
              <div
                key={comp.id}
                className="group py-3 grid grid-cols-1 md:grid-cols-[180px_220px_minmax(0,1fr)_auto] gap-2.5 items-center"
              >
                <input
                  value={comp.name}
                  onChange={(e) => {
                    const next = [...draft.competitors]
                    next[idx] = { ...comp, name: e.target.value }
                    onUpdate({ competitors: next })
                  }}
                  placeholder="竞品 / 对标品牌名"
                  className={`${CLIENT_INPUT} font-medium`}
                />
                <input
                  value={comp.positioning}
                  onChange={(e) => {
                    const next = [...draft.competitors]
                    next[idx] = { ...comp, positioning: e.target.value }
                    onUpdate({ competitors: next })
                  }}
                  placeholder="定位 / 特色标签"
                  className={CLIENT_INPUT}
                />
                <input
                  value={comp.note}
                  onChange={(e) => {
                    const next = [...draft.competitors]
                    next[idx] = { ...comp, note: e.target.value }
                    onUpdate({ competitors: next })
                  }}
                  placeholder="近期线下打法与我方差异化策略…"
                  className={CLIENT_INPUT}
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdate(
                      { competitors: draft.competitors.filter((item) => item.id !== comp.id) },
                      true
                    )
                  }
                  aria-label={`移除 ${comp.name}`}
                  className="opacity-0 group-hover:opacity-100 p-1.5 text-zinc-400 hover:text-rose-500 transition-opacity justify-self-end"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-[180px_220px_minmax(0,1fr)_auto] gap-2 pt-1">
          <input
            value={compName}
            onChange={(e) => setCompName(e.target.value)}
            placeholder="新增竞品 / 对标品牌"
            className={`${CLIENT_INPUT} h-8 py-0`}
          />
          <input
            value={compPos}
            onChange={(e) => setCompPos(e.target.value)}
            placeholder="定位（如：头部老洋房叙事）"
            className={`${CLIENT_INPUT} h-8 py-0`}
          />
          <input
            value={compNote}
            onChange={(e) => setCompNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                handleAddCompetitor()
              }
            }}
            placeholder="差异化或对标备注…"
            className={`${CLIENT_INPUT} h-8 py-0`}
          />
          <button
            type="button"
            disabled={!compName.trim()}
            onClick={handleAddCompetitor}
            className={`${CLIENT_BTN_SECONDARY} h-8 py-0 justify-center`}
          >
            <Plus className="w-3.5 h-3.5" />
            添加竞品
          </button>
        </div>
      </section>
    </div>
  )
}
