import React from 'react'

export interface CostCategorySlice {
  category: string
  midTotal: number
  minTotal: number
  maxTotal: number
  percentage: number
  itemCount: number
}

export interface CostCompositionBarProps {
  slices: CostCategorySlice[]
  hoveredCategory: string | null
  onHoverCategory: (category: string | null) => void
  onSelectCategory?: (category: string) => void
}

function getSliceColorClass(rank: number): string {
  if (rank === 0) return 'bg-[#225d4e]/85 dark:bg-emerald-400/80'
  if (rank === 1) return 'bg-[#225d4e]/60 dark:bg-emerald-400/55'
  if (rank === 2) return 'bg-[#225d4e]/40 dark:bg-emerald-400/35'
  if (rank === 3) return 'bg-zinc-400/75 dark:bg-zinc-500/70'
  if (rank === 4) return 'bg-zinc-300/90 dark:bg-zinc-600/65'
  return 'bg-zinc-200 dark:bg-zinc-700/65'
}

/**
 * Stacked 8px cost-composition bar matching the DirectionsPanel spatial allocation language,
 * with bidirectional hover/focus linkage to budget table category rows.
 */
export const CostCompositionBar: React.FC<CostCompositionBarProps> = ({
  slices,
  hoveredCategory,
  onHoverCategory,
  onSelectCategory
}) => {
  const nonZeroSlices = slices.filter((s) => s.midTotal > 0)
  if (nonZeroSlices.length === 0) {
    return null
  }

  const totalMid = nonZeroSlices.reduce((sum, s) => sum + s.midTotal, 0)
  const topThree = nonZeroSlices.slice(0, 3)
  const rest = nonZeroSlices.slice(3)
  const restPct = rest.reduce((sum, s) => sum + s.percentage, 0)
  const restItemCount = rest.reduce((sum, s) => sum + s.itemCount, 0)
  const hoveredSlice = hoveredCategory
    ? nonZeroSlices.find((s) => s.category === hoveredCategory) || null
    : null

  return (
    <div className="max-w-[960px] space-y-2">
      {/* Stacked 8px proportional bar */}
      <div
        className="flex h-2 w-full gap-px overflow-hidden rounded-[2px] bg-black/[0.045] dark:bg-white/[0.06]"
        role="group"
        aria-label="成本分类占比"
      >
        {nonZeroSlices.map((slice, idx) => {
          const widthPct = totalMid > 0 ? (slice.midTotal / totalMid) * 100 : 0
          const isHovered = hoveredCategory === slice.category
          const isDimmed = Boolean(hoveredCategory && !isHovered)
          const formattedPct = slice.percentage.toFixed(slice.percentage >= 10 ? 0 : 1)

          return (
            <button
              key={slice.category}
              type="button"
              onMouseEnter={() => onHoverCategory(slice.category)}
              onMouseLeave={() => onHoverCategory(null)}
              onFocus={() => onHoverCategory(slice.category)}
              onBlur={() => onHoverCategory(null)}
              onClick={() => onSelectCategory?.(slice.category)}
              style={{
                width: `${widthPct}%`,
                transition: 'width 260ms var(--ease-move), opacity 160ms ease'
              }}
              aria-label={`${slice.category} 占 ${formattedPct}%`}
              title={`${slice.category} · ${formattedPct}%（${slice.itemCount} 项）`}
              className={`h-full min-w-[3px] focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#225d4e] dark:focus-visible:ring-emerald-300 ${getSliceColorClass(idx)} ${
                isDimmed ? 'opacity-30' : 'opacity-100'
              }`}
            />
          )
        })}
      </div>

      {/* Inline concise legend: top 3 + remaining grouped */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-zinc-500 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {topThree.map((slice, idx) => {
            const isHovered = hoveredCategory === slice.category
            const isDimmed = Boolean(hoveredCategory && !isHovered)
            return (
              <button
                key={slice.category}
                type="button"
                onMouseEnter={() => onHoverCategory(slice.category)}
                onMouseLeave={() => onHoverCategory(null)}
                onFocus={() => onHoverCategory(slice.category)}
                onBlur={() => onHoverCategory(null)}
                onClick={() => onSelectCategory?.(slice.category)}
                className={`inline-flex items-center gap-1.5 rounded-[3px] transition-opacity duration-150 ${
                  isHovered ? 'text-zinc-900 dark:text-zinc-100 font-medium' : ''
                } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-[1px] shrink-0 ${getSliceColorClass(idx)}`}
                />
                <span>{slice.category}</span>
                <span className="tabular-nums text-zinc-600 dark:text-zinc-300">
                  {slice.percentage.toFixed(0)}%
                </span>
              </button>
            )
          })}

          {rest.length > 0 && (
            <span
              className={`inline-flex items-center gap-1.5 transition-opacity duration-150 ${
                hoveredSlice && !topThree.some((t) => t.category === hoveredSlice.category)
                  ? 'text-zinc-900 dark:text-zinc-100 font-medium'
                  : ''
              }`}
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-[1px] shrink-0 bg-zinc-300 dark:bg-zinc-600"
              />
              <span className="tabular-nums">其他 {restItemCount} 项</span>
              <span className="tabular-nums">{restPct.toFixed(0)}%</span>
            </span>
          )}
        </div>

        {hoveredSlice && (
          <span className="tabular-nums text-zinc-700 dark:text-zinc-200 font-medium">
            {hoveredSlice.category} · {hoveredSlice.percentage.toFixed(1)}%
          </span>
        )}
      </div>
    </div>
  )
}
