import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Compass,
  FolderPlus,
  Lightbulb,
  MessageSquare,
  Sparkles,
  Swords,
  Target,
  Users,
  Wallet
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type {
  AIProviderKind,
  ClientProfile,
  CreateProjectInput,
  LibraryItem,
  Project
} from '@shared/types'
import { ModelSwitcher } from '../../components/ui/ModelSwitcher'
import { useReducedMotion } from '../../components/ui/motion'
import { TickMeter } from '../../components/ui/TickMeter'
import { UnderlineTabs } from '../../components/ui/UnderlineTabs'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import type { ClientDetailTab } from './ClientDetailWorkspace'
import {
  CLIENT_BTN_SECONDARY,
  CLIENT_DIVIDER,
  formatShortTime
} from './clientConstants'

const PROVIDER_LABELS: Record<AIProviderKind, string> = {
  'local-antigravity': 'Antigravity',
  'local-codex': 'Codex',
  'local-claude-code': 'Claude Code',
  'local-kimi-code': 'Kimi Code',
  'api-openai-compat': 'OpenAI API',
  'api-anthropic': 'Claude API',
  'api-gemini': 'Gemini API',
  'api-image': '生图 API',
  'builtin-demo': '离线推演'
}

type TocSectionId =
  | 'summary'
  | 'patterns'
  | 'worked'
  | 'pitfalls'
  | 'opportunities'
  | 'execution'
  | 'themes'

interface Props {
  draft: ClientProfile
  clientProjects: Project[]
  clientAssets: LibraryItem[]
  scrollContainerRef: React.RefObject<HTMLDivElement | null>
  focusInstruction: string
  onFocusInstructionChange: (value: string) => void
  onRunAnalysis: () => void
  onNavigateTab: (tab: ClientDetailTab) => void
  onStartProjectFromTheme: (preset: Partial<CreateProjectInput>) => void
}

export const ClientAnalysisTab: React.FC<Props> = ({
  draft,
  clientProjects,
  clientAssets,
  scrollContainerRef,
  focusInstruction,
  onFocusInstructionChange,
  onRunAnalysis,
  onNavigateTab,
  onStartProjectFromTheme
}) => {
  const {
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    openAgentWithClient
  } = useWorkspaceStore()

  const reducedMotion = useReducedMotion()
  const isAnalyzingThis = Boolean(
    isAgentRunning && activeRunMeta?.source === 'client' && activeRunMeta.clientId === draft.id
  )

  const analysis = draft.brandAnalysis
  const [activeSection, setActiveSection] = useState<TocSectionId>('summary')
  const [flashedThemeIdx, setFlashedThemeIdx] = useState<number | null>(null)
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({})

  // Readiness meter: 5 items
  const refTotal = clientAssets.length + draft.referenceLinks.length
  const readinessSteps = useMemo(
    () => [
      { label: `过往案例 ${draft.pastCases.length}/2`, done: draft.pastCases.length >= 2 },
      { label: `决策人 ${draft.stakeholders.length}`, done: draft.stakeholders.length >= 1 },
      { label: `红线 ${draft.redlines.length}`, done: draft.redlines.length >= 1 },
      { label: `关联项目 ${clientProjects.length}`, done: clientProjects.length >= 1 },
      { label: `参考资料 ${refTotal}`, done: refTotal >= 1 }
    ],
    [draft.pastCases.length, draft.stakeholders.length, draft.redlines.length, clientProjects.length, refTotal]
  )
  const readyCount = readinessSteps.filter((s) => s.done).length

  // Single short actionable hint for the first missing item
  const nextHint = useMemo<{ label: string; tab: ClientDetailTab } | null>(() => {
    if (draft.pastCases.length < 2) return { label: '补充过往案例', tab: 'cases' }
    if (draft.stakeholders.length < 1) return { label: '补充决策人', tab: 'stakeholders' }
    if (draft.redlines.length < 1) return { label: '补充品牌红线', tab: 'stakeholders' }
    if (refTotal < 1) return { label: '补充参考资料', tab: 'references' }
    return null
  }, [draft.pastCases.length, draft.stakeholders.length, draft.redlines.length, refTotal])

  // Sync sticky mini TOC via IntersectionObserver
  useEffect(() => {
    if (!analysis) return
    const root = scrollContainerRef.current
    if (!root || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        const id = visible[0]?.target.getAttribute('data-toc-id') as TocSectionId | null
        if (id) setActiveSection(id)
      },
      {
        root,
        rootMargin: '-12% 0px -65% 0px',
        threshold: [0, 0.25, 0.6]
      }
    )

    for (const el of Object.values(sectionRefs.current)) {
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [analysis, scrollContainerRef])

  const jumpToSection = (id: TocSectionId): void => {
    setActiveSection(id)
    const el = sectionRefs.current[id]
    if (el) {
      el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
    }
  }

  const tocOptions = useMemo(() => {
    if (!analysis) return []
    const execCount =
      analysis.stakeholderPitchStrategy.length +
      analysis.budgetAndExecutionAdvice.length +
      analysis.competitorDiffHints.length
    return [
      { value: 'summary' as const, label: '执行摘要' },
      {
        value: 'patterns' as const,
        label: '打法规律',
        badge: analysis.brandPatternInsights.length
      },
      {
        value: 'worked' as const,
        label: '高好评打法',
        badge: analysis.whatWorked.length
      },
      {
        value: 'pitfalls' as const,
        label: '踩坑与雷同',
        badge: analysis.pitfallsAndSaturation.length
      },
      {
        value: 'opportunities' as const,
        label: '破局机会',
        badge: analysis.opportunityGaps.length
      },
      {
        value: 'execution' as const,
        label: '拿单与执行',
        badge: execCount
      },
      {
        value: 'themes' as const,
        label: '提案方向',
        badge: analysis.recommendedNextThemes.length
      }
    ]
  }, [analysis])

  return (
    <div className="max-w-[960px] mx-auto px-6 py-7 space-y-6 selectable">
      {/* Context Readiness Meter & Compact Composer Row */}
      <div className={`pb-5 border-b ${CLIENT_DIVIDER} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <TickMeter steps={readinessSteps} size="sm" />
            <span className="text-zinc-600 dark:text-zinc-300 tabular-nums font-medium">
              上下文 {readyCount}/5
            </span>
            {nextHint && (
              <button
                type="button"
                onClick={() => onNavigateTab(nextHint.tab)}
                className="ae-press inline-flex items-center gap-1 text-[#225d4e] dark:text-emerald-300 hover:underline"
              >
                <span>{nextHint.label}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              openAgentWithClient(
                draft.id,
                `基于「${draft.name}」的品牌档案、我方与别家的过往案例，请帮我深入分析该品牌的线下策略机会。`
              )
            }
            className={`${CLIENT_BTN_SECONDARY} h-7 py-0 text-[12px]`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            在 Agent 中深聊
          </button>
        </div>

        {/* Merged Compact Composer: Focus Instruction + ModelSwitcher */}
        <div className="ae-composer rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] px-3 py-1.5 flex items-center gap-2 focus-within:border-[#225d4e]/60 dark:focus-within:border-emerald-400/50">
          <input
            value={focusInstruction}
            onChange={(e) => onFocusInstructionChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && !isAgentRunning) {
                e.preventDefault()
                onRunAnalysis()
              }
            }}
            placeholder="可选：输入本次分析重点（回车开始分析）…"
            className="flex-1 min-w-0 bg-transparent text-[12.5px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none py-1"
          />
          <div className="h-4 w-px bg-black/[0.08] dark:bg-white/[0.1] shrink-0" />
          <ModelSwitcher compact />
        </div>

        {/* Running Hairline Sweep + Static Status Dot */}
        {isAnalyzingThis && (
          <div className="space-y-1.5 pt-0.5">
            <div className="h-[2px] w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
              <div className="ae-animate-sweep h-full w-2/5 rounded-full bg-[#225d4e] dark:bg-emerald-400" />
            </div>
            <div className="flex items-center gap-2 text-[12px] text-[#225d4e] dark:text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400 shrink-0" />
              <span className="truncate">
                {latestLiveStatus?.text || '正在综合分析品牌档案与过往案例…'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Empty State (F16: terse, zero fluff) */}
      {!analysis ? (
        <div className="py-20 text-center space-y-3">
          <Sparkles className="w-5 h-5 mx-auto text-zinc-300 dark:text-zinc-600" />
          <h3 className="text-[14px] font-medium text-zinc-900 dark:text-zinc-100">
            尚未生成全局分析
          </h3>
        </div>
      ) : (
        /* ==================== EDITORIAL READING COLUMN + STICKY MINI TOC ==================== */
        <div
          key={analysis.generatedAt}
          className={`grid grid-cols-1 lg:grid-cols-[minmax(0,720px)_156px] gap-10 items-start justify-between transition-opacity duration-200 ${
            isAnalyzingThis ? 'opacity-50 pointer-events-none' : 'opacity-100'
          }`}
        >
          {/* Main Editorial Column */}
          <div className="min-w-0 space-y-9">
            {/* 01 Executive Summary */}
            <section
              ref={(el) => {
                sectionRefs.current.summary = el
              }}
              data-toc-id="summary"
              style={{ '--i': 0 } as React.CSSProperties}
              className="ae-enter scroll-mt-6 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                  <h3 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
                    品牌线下全局总评
                  </h3>
                </div>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {PROVIDER_LABELS[analysis.providerUsed] || analysis.providerUsed} ·{' '}
                  {formatShortTime(analysis.generatedAt)}
                </span>
              </div>

              {analysis.focusInstruction && (
                <div className="text-[12px] text-zinc-500 dark:text-zinc-400">
                  分析聚焦：{analysis.focusInstruction}
                </div>
              )}

              <blockquote className="text-[15px] text-zinc-800 dark:text-zinc-200 leading-[1.8] border-l-2 border-[#225d4e] dark:border-emerald-400 pl-4 py-0.5">
                {analysis.executiveSummary}
              </blockquote>
            </section>

            {/* 02 Patterns */}
            <section
              ref={(el) => {
                sectionRefs.current.patterns = el
              }}
              data-toc-id="patterns"
              style={{ '--i': 1 } as React.CSSProperties}
              className={`ae-enter scroll-mt-6 pt-6 border-t ${CLIENT_DIVIDER}`}
            >
              <CollapsibleInsightSection
                icon={<Target className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />}
                title="品牌活动演进与打法规律"
                items={analysis.brandPatternInsights}
                dotClass="bg-zinc-400 dark:bg-zinc-500"
              />
            </section>

            {/* 03 What Worked */}
            <section
              ref={(el) => {
                sectionRefs.current.worked = el
              }}
              data-toc-id="worked"
              style={{ '--i': 2 } as React.CSSProperties}
              className={`ae-enter scroll-mt-6 pt-6 border-t ${CLIENT_DIVIDER}`}
            >
              <CollapsibleInsightSection
                icon={<CheckCircle2 className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />}
                title="历史已验证的高好评打法"
                items={analysis.whatWorked}
                dotClass="bg-[#225d4e] dark:bg-emerald-400"
              />
            </section>

            {/* 04 Pitfalls & Saturation */}
            <section
              ref={(el) => {
                sectionRefs.current.pitfalls = el
              }}
              data-toc-id="pitfalls"
              style={{ '--i': 3 } as React.CSSProperties}
              className={`ae-enter scroll-mt-6 pt-6 border-t ${CLIENT_DIVIDER}`}
            >
              <CollapsibleInsightSection
                icon={<AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                title="踩坑教训与别家雷同预警"
                items={analysis.pitfallsAndSaturation}
                dotClass="bg-amber-500"
              />
            </section>

            {/* 05 Opportunity Gaps */}
            <section
              ref={(el) => {
                sectionRefs.current.opportunities = el
              }}
              data-toc-id="opportunities"
              style={{ '--i': 4 } as React.CSSProperties}
              className={`ae-enter scroll-mt-6 pt-6 border-t ${CLIENT_DIVIDER}`}
            >
              <CollapsibleInsightSection
                icon={<Lightbulb className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />}
                title="体验空白与差异化破局机会"
                items={analysis.opportunityGaps}
                dotClass="bg-[#225d4e] dark:bg-emerald-400"
              />
            </section>

            {/* 06 Stakeholder Pitch, Budget & Competitor Diff */}
            <section
              ref={(el) => {
                sectionRefs.current.execution = el
              }}
              data-toc-id="execution"
              style={{ '--i': 5 } as React.CSSProperties}
              className={`ae-enter scroll-mt-6 pt-6 border-t ${CLIENT_DIVIDER} space-y-6`}
            >
              <CollapsibleInsightSection
                icon={<Users className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />}
                title="决策人提案拿单策略"
                items={analysis.stakeholderPitchStrategy}
                dotClass="bg-[#225d4e] dark:bg-emerald-400"
              />
              <CollapsibleInsightSection
                icon={<Wallet className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />}
                title="预算分配与执行排雷建议"
                items={analysis.budgetAndExecutionAdvice}
                dotClass="bg-zinc-400 dark:bg-zinc-500"
              />
              <CollapsibleInsightSection
                icon={<Swords className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />}
                title="竞品与友商差异化提示"
                items={analysis.competitorDiffHints}
                dotClass="bg-zinc-400 dark:bg-zinc-500"
              />
            </section>

            {/* 07 Recommended Next Pitch Themes (Numbered Editorial Hairline Rows, Zero Cards) */}
            {analysis.recommendedNextThemes.length > 0 && (
              <section
                ref={(el) => {
                  sectionRefs.current.themes = el
                }}
                data-toc-id="themes"
                style={{ '--i': 6 } as React.CSSProperties}
                className={`ae-enter scroll-mt-6 pt-6 border-t ${CLIENT_DIVIDER} space-y-3`}
              >
                <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                  推荐下次提案切入方向
                </h3>

                <div
                  className={`border-t ${CLIENT_DIVIDER} divide-y divide-black/[0.06] dark:divide-white/[0.07]`}
                >
                  {analysis.recommendedNextThemes.map((theme, idx) => (
                    <div
                      key={idx}
                      className={`ae-row group py-4 px-2.5 flex items-start justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.025] ${
                        flashedThemeIdx === idx ? 'ae-row-flash' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <span className="text-[11.5px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5 shrink-0 w-5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                              {theme.title}
                            </h4>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                              {EVENT_DOMAIN_PRESETS[theme.eventType].shortLabel}
                            </span>
                          </div>
                          <p className="text-[12.5px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                            {theme.angle}
                          </p>
                          <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            {theme.whyItFits}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setFlashedThemeIdx(idx)
                          window.setTimeout(() => {
                            setFlashedThemeIdx((cur) => (cur === idx ? null : cur))
                          }, 600)
                          onStartProjectFromTheme({
                            clientId: draft.id,
                            name: theme.title,
                            eventType: theme.eventType,
                            city: draft.preferredCities[0] || '上海',
                            venueType: draft.preferredVenues[0] || '商圈室内中庭',
                            rawBriefText: `【基于「${draft.name}」全局品牌洞察立项】\n推荐主题：${theme.title}\n创意切入点：${theme.angle}\n策略契合理由：${theme.whyItFits}`
                          })
                        }}
                        className={`${CLIENT_BTN_SECONDARY} ae-reveal h-7 py-0 shrink-0`}
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        以此方向立项
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Sticky Mini TOC */}
          <aside className="hidden lg:block sticky top-6 w-[156px] shrink-0">
            <UnderlineTabs<TocSectionId>
              orientation="vertical"
              ariaLabel="分析报告目录"
              value={activeSection}
              onChange={jumpToSection}
              options={tocOptions}
            />
          </aside>
        </div>
      )}
    </div>
  )
}

const CollapsibleInsightSection: React.FC<{
  icon: React.ReactNode
  title: string
  items: string[]
  dotClass: string
}> = ({ icon, title, items, dotClass }) => {
  const [expanded, setExpanded] = useState(false)
  const visibleItems = items.slice(0, 3)
  const overflowItems = items.slice(3)

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        {icon}
        <h4 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">{title}</h4>
      </div>

      {items.length === 0 ? (
        <p className="text-[12px] text-zinc-500 dark:text-zinc-400">暂无条目</p>
      ) : (
        <div className="space-y-2">
          <ul className="space-y-2 text-[13px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {visibleItems.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className={`w-1.5 h-1.5 rounded-full mt-[9px] shrink-0 ${dotClass}`} />
                <span>{item.replace(/\*\*(.*?)\*\*/g, '$1')}</span>
              </li>
            ))}
          </ul>

          {overflowItems.length > 0 && (
            <>
              <div className="ae-collapse" data-open={expanded ? 'true' : 'false'}>
                <div>
                  <ul className="space-y-2 pt-2 text-[13px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {overflowItems.map((item, idx) => (
                      <li key={idx + 3} className="flex items-start gap-2.5">
                        <span className={`w-1.5 h-1.5 rounded-full mt-[9px] shrink-0 ${dotClass}`} />
                        <span>{item.replace(/\*\*(.*?)\*\*/g, '$1')}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
                className="ae-press inline-flex items-center gap-1 text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300 tabular-nums pt-0.5"
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    expanded ? 'rotate-180' : ''
                  }`}
                />
                <span>{expanded ? '收起' : `展开其余 ${overflowItems.length} 条`}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
