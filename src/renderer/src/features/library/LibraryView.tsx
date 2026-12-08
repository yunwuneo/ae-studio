import React, { useMemo, useState } from 'react'
import { Bookmark, ExternalLink, Search, Star } from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { ReferenceCategory } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

const CATEGORY_LABELS: Record<ReferenceCategory | 'all', string> = {
  all: '全部类别',
  spatial: '空间造型',
  facade: '门头与坪效',
  interaction: '互动机制',
  lighting: '灯光与材质',
  graphic: '平面延展'
}

export const LibraryView: React.FC = () => {
  const { projects, selectProject } = useWorkspaceStore()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ReferenceCategory | 'all'>('all')
  const [starredOnly, setStarredOnly] = useState(false)

  const allItems = useMemo(() => {
    return projects.flatMap((p) =>
      p.references.map((ref) => ({
        ...ref,
        projectId: p.id,
        projectName: p.name,
        eventType: p.eventType
      }))
    )
  }, [projects])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allItems.filter((item) => {
      if (starredOnly && !item.isStarred) return false
      if (category !== 'all' && item.category !== category) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.highlights.some((h) => h.toLowerCase().includes(q))
      )
    })
  }, [allItems, category, query, starredOnly])

  return (
    <div className="h-full overflow-y-auto px-8 py-7 max-w-6xl mx-auto">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            个人灵感与案例资产库
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            跨项目沉淀线下快闪、巡展与展会的优秀空间参考、材质拆解与高转化互动玩法
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索材质、互动、案例…"
              className="pl-8 pr-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none w-56"
            />
          </div>
          <button
            onClick={() => setStarredOnly(!starredOnly)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] border transition-colors ${
              starredOnly
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-800 dark:text-amber-300 font-medium'
                : 'border-black/[0.1] dark:border-white/[0.12] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${starredOnly ? 'fill-current' : ''}`} />
            仅看精选收藏
          </button>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 mb-5">
        {(Object.keys(CATEGORY_LABELS) as Array<ReferenceCategory | 'all'>).map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-3 py-1 rounded-full text-[12px] transition-colors ${
              category === cat
                ? 'bg-[#225d4e] text-white font-medium'
                : 'bg-black/[0.045] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.08]'
            }`}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-20 text-center text-zinc-400">
          <Bookmark className="w-9 h-9 mx-auto mb-2 opacity-30" />
          <p className="text-[13px]">暂无匹配的灵感案例</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={`${item.projectId}-${item.id}`}
              className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1C1D22] overflow-hidden flex flex-col"
            >
              {item.localAssetUrl || item.imageUrl ? (
                <div className="h-36 relative bg-zinc-900 overflow-hidden">
                  <img
                    src={item.localAssetUrl || item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] text-white">
                    <span className="px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-xs">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    {item.isStarred && <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />}
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 text-[13.5px] font-semibold text-white leading-snug line-clamp-2">
                    {item.title}
                  </div>
                </div>
              ) : (
                <div
                  className={`h-28 p-4 flex flex-col justify-between bg-gradient-to-br ${
                    item.accentGradient || 'from-zinc-800 via-slate-700 to-emerald-950'
                  } text-white`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-xs">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    {item.isStarred && <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />}
                  </div>
                  <div className="text-[13.5px] font-semibold leading-snug line-clamp-2">
                    {item.title}
                  </div>
                </div>
              )}

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <ul className="space-y-1.5 text-[12px] text-zinc-600 dark:text-zinc-300 leading-relaxed list-disc pl-4">
                  {item.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>

                <div className="pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between text-[11px] text-zinc-400">
                  <button
                    onClick={() => selectProject(item.projectId, 'strategy')}
                    className="hover:text-[#225d4e] dark:hover:text-emerald-400 truncate max-w-[170px]"
                  >
                    {EVENT_DOMAIN_PRESETS[item.eventType].shortLabel} · {item.projectName}
                  </button>
                  {item.sourceUrl && (
                    <button
                      onClick={() => void window.aeStudio.openExternal(item.sourceUrl)}
                      className="inline-flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      来源
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
