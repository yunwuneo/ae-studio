import React, { useMemo } from 'react'
import { ExternalLink, Paperclip, Star, Trash2 } from 'lucide-react'
import type { ClientCaseOwnership, ClientPastCase, LibraryItem } from '@shared/types'
import { CASE_OWNERSHIP_META } from './clientConstants'

interface Props {
  cases: ClientPastCase[]
  clientAssets: LibraryItem[]
  ownerFilter: ClientCaseOwnership | 'all'
  flashedCaseId?: string | null
  onEditCase: (entry: ClientPastCase) => void
  onDeleteCase: (caseId: string) => void
}

function getYear(entry: ClientPastCase): string {
  const src = entry.date?.trim() || entry.updatedAt || ''
  const match = src.match(/^(\d{4})/)
  return match ? match[1] : '未定'
}

export const CaseTimeline: React.FC<Props> = ({
  cases,
  clientAssets,
  ownerFilter,
  flashedCaseId,
  onEditCase,
  onDeleteCase
}) => {
  const yearGroups = useMemo(() => {
    const sorted = [...cases].sort((a, b) =>
      (b.date || b.updatedAt).localeCompare(a.date || a.updatedAt)
    )
    const map = new Map<string, ClientPastCase[]>()
    for (const entry of sorted) {
      const y = getYear(entry)
      const list = map.get(y)
      if (list) list.push(entry)
      else map.set(y, [entry])
    }
    return Array.from(map.entries())
  }, [cases])

  const assetIdSet = useMemo(() => new Set(clientAssets.map((a) => a.id)), [clientAssets])

  const renderCaseContent = (entry: ClientPastCase, showOwnerBadge = false): React.ReactNode => {
    const ownerMeta = CASE_OWNERSHIP_META[entry.ownership]
    const linkedAssetCount = entry.linkedLibraryItemIds.filter((id) => assetIdSet.has(id)).length
    const metaParts = [
      entry.city,
      entry.venue,
      entry.date
    ].filter(Boolean)
    const digest = entry.takeawaysForUs?.trim() || entry.highlights[0] || ''

    return (
      <div className="flex items-start gap-3 min-w-0 flex-1">
        {entry.localAssetUrl && (
          <div className="w-[48px] h-[36px] rounded overflow-hidden shrink-0 border border-black/[0.08] dark:border-white/[0.1] bg-zinc-100 dark:bg-[#141518] mt-0.5">
            <img
              src={entry.localAssetUrl}
              alt={entry.title}
              style={{ transition: 'transform 700ms var(--ease-out-expo)' }}
              className="w-full h-full object-cover group-hover:scale-[1.04]"
            />
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {showOwnerBadge && (
                <span
                  className={`inline-flex items-center px-1.5 py-0 rounded border text-[10px] font-medium shrink-0 ${ownerMeta.badgeClass}`}
                >
                  {ownerMeta.shortLabel}
                </span>
              )}
              <span className="text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                {entry.title}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {linkedAssetCount > 0 && (
                <span
                  title={`${linkedAssetCount} 个关联附件`}
                  className="inline-flex items-center gap-0.5 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400 mr-0.5"
                >
                  <Paperclip className="w-3 h-3" />
                  {linkedAssetCount}
                </span>
              )}
              {entry.sourceUrl && /^https?:\/\//i.test(entry.sourceUrl) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    void window.aeStudio.openExternal(entry.sourceUrl)
                  }}
                  title="打开原文链接"
                  aria-label="打开原文链接"
                  className="ae-press ae-reveal p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300"
                >
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onDeleteCase(entry.id)
                }}
                title="删除案例"
                aria-label={`删除案例 ${entry.title}`}
                className="ae-press ae-reveal p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-rose-500"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            {metaParts.length > 0 && (
              <span className="truncate max-w-[260px]">{metaParts.join(' · ')}</span>
            )}
            {entry.rating && (
              <span className="inline-flex items-center gap-0.5 shrink-0">
                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                {entry.rating}
              </span>
            )}
          </div>

          {digest && (
            <p className="text-[12px] text-zinc-500 dark:text-zinc-400 line-clamp-1 pt-0.5">
              {digest}
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="@container w-full">
      {/* Column header legend (dual-track mode >= 900px) */}
      <div className="hidden @[900px]:grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center pb-3 mb-2 border-b border-black/[0.06] dark:border-white/[0.07] text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
        <div
          className={`text-right pr-3 transition-opacity duration-200 ${
            ownerFilter !== 'all' && ownerFilter !== 'ours' ? 'opacity-30' : 'opacity-100'
          }`}
        >
          我们做的
        </div>
        <div
          className={`text-center px-2 whitespace-nowrap text-[11px] font-normal text-zinc-500 dark:text-zinc-400 transition-opacity duration-200 ${
            ownerFilter !== 'all' && ownerFilter !== 'inhouse' ? 'opacity-30' : 'opacity-100'
          }`}
        >
          ◇ 品牌自办
        </div>
        <div
          className={`pl-3 transition-opacity duration-200 ${
            ownerFilter !== 'all' && ownerFilter !== 'external' ? 'opacity-30' : 'opacity-100'
          }`}
        >
          别家做的
        </div>
      </div>

      {/* Year Groups */}
      <div className="space-y-6">
        {yearGroups.map(([year, entries]) => (
          <div key={year} className="relative">
            {/* Sticky Year Marker */}
            <div className="sticky top-0 z-20 py-1.5 flex items-center @[900px]:justify-center pointer-events-none">
              <span className="px-2 py-0.5 rounded bg-[#F7F7F5]/95 dark:bg-[#111214]/95 border border-black/[0.07] dark:border-white/[0.09] text-[11px] font-mono tabular-nums font-medium text-zinc-500 dark:text-zinc-400">
                {year}
              </span>
            </div>

            {/* Dual-track (>= 900px) */}
            <div className="hidden @[900px]:block relative mt-1">
              {/* Centered hairline vertical axis */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-px w-px bg-black/[0.08] dark:bg-white/[0.09]"
              />

              <div className="space-y-3 py-1">
                {entries.map((entry) => {
                  const dimmed = ownerFilter !== 'all' && entry.ownership !== ownerFilter
                  const isFlashed = flashedCaseId === entry.id

                  if (entry.ownership === 'inhouse') {
                    return (
                      <div
                        key={entry.id}
                        className={`relative z-10 flex flex-col items-center py-1 transition-opacity duration-200 ${
                          dimmed ? 'opacity-30' : 'opacity-100'
                        }`}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => onEditCase(entry)}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              onEditCase(entry)
                            }
                          }}
                          className={`group w-full max-w-[560px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg border border-black/[0.07] dark:border-white/[0.08] bg-[#F7F7F5] dark:bg-[#111214] hover:border-[#225d4e]/40 dark:hover:border-emerald-400/40 cursor-pointer transition-colors ${
                            isFlashed ? 'ae-row-flash' : ''
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rotate-45 shrink-0 border border-zinc-400 dark:border-zinc-500 bg-white dark:bg-[#17181B] group-hover:scale-125 group-hover:border-[#225d4e] dark:group-hover:border-emerald-400 transition-transform duration-150"
                          />
                          {renderCaseContent(entry, true)}
                        </div>
                      </div>
                    )
                  }

                  const isOurs = entry.ownership === 'ours'

                  return (
                    <div
                      key={entry.id}
                      className={`group/item grid grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] items-start transition-opacity duration-200 ${
                        dimmed ? 'opacity-30' : 'opacity-100'
                      }`}
                    >
                      {/* Left Track: Ours */}
                      <div className="min-w-0 pr-0 flex justify-end">
                        {isOurs && (
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => onEditCase(entry)}
                            onKeyDown={(e) => {
                              if (e.target !== e.currentTarget) return
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                onEditCase(entry)
                              }
                            }}
                            className={`group w-full max-w-[460px] flex items-start gap-2.5 py-2 px-3 rounded-lg cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors ${
                              isFlashed ? 'ae-row-flash' : ''
                            }`}
                          >
                            {renderCaseContent(entry, false)}
                            {/* 12px connecting hairline */}
                            <span
                              aria-hidden="true"
                              className="w-3 h-px shrink-0 mt-[11px] -mr-3 bg-black/[0.12] dark:bg-white/[0.15] group-hover:bg-[#225d4e] dark:group-hover:bg-emerald-400 group-hover/item:bg-[#225d4e] dark:group-hover/item:bg-emerald-400 transition-colors duration-150"
                            />
                          </div>
                        )}
                      </div>

                      {/* Center Node */}
                      <div className="flex justify-center pt-[7px] relative z-10">
                        <span
                          aria-hidden="true"
                          className={`w-2 h-2 rounded-full transition-transform duration-150 group-hover/item:scale-125 ${
                            isOurs
                              ? 'bg-[#225d4e] dark:bg-emerald-400'
                              : 'bg-amber-500 dark:bg-amber-400'
                          }`}
                        />
                      </div>

                      {/* Right Track: External */}
                      <div className="min-w-0 pl-0 flex justify-start">
                        {!isOurs && (
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => onEditCase(entry)}
                            onKeyDown={(e) => {
                              if (e.target !== e.currentTarget) return
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                onEditCase(entry)
                              }
                            }}
                            className={`group w-full max-w-[460px] flex items-start gap-2.5 py-2 px-3 rounded-lg cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors ${
                              isFlashed ? 'ae-row-flash' : ''
                            }`}
                          >
                            {/* 12px connecting hairline */}
                            <span
                              aria-hidden="true"
                              className="w-3 h-px shrink-0 mt-[11px] -ml-3 bg-black/[0.12] dark:bg-white/[0.15] group-hover:bg-[#225d4e] dark:group-hover:bg-emerald-400 group-hover/item:bg-[#225d4e] dark:group-hover/item:bg-emerald-400 transition-colors duration-150"
                            />
                            {renderCaseContent(entry, false)}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Single-track degradation (< 900px) */}
            <div className="@[900px]:hidden relative mt-1 pl-4 border-l border-black/[0.08] dark:border-white/[0.09] space-y-2 py-1">
              {entries.map((entry) => {
                const dimmed = ownerFilter !== 'all' && entry.ownership !== ownerFilter
                const isFlashed = flashedCaseId === entry.id
                const isOurs = entry.ownership === 'ours'
                const isInhouse = entry.ownership === 'inhouse'

                return (
                  <div
                    key={entry.id}
                    className={`group/item relative transition-opacity duration-200 ${
                      dimmed ? 'opacity-30' : 'opacity-100'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[20.5px] top-3.5 w-2 h-2 transition-transform duration-150 group-hover/item:scale-125 ${
                        isInhouse
                          ? 'rotate-45 border border-zinc-400 dark:border-zinc-500 bg-white dark:bg-[#17181B]'
                          : isOurs
                            ? 'rounded-full bg-[#225d4e] dark:bg-emerald-400'
                            : 'rounded-full bg-amber-500 dark:bg-amber-400'
                      }`}
                    />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onEditCase(entry)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onEditCase(entry)
                        }
                      }}
                      className={`group flex items-start gap-2.5 py-2 px-3 rounded-lg cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors ${
                        isFlashed ? 'ae-row-flash' : ''
                      }`}
                    >
                      {renderCaseContent(entry, true)}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
