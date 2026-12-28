import React from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  FolderPlus,
  Lightbulb,
  Loader2,
  MessageSquare,
  Sparkles,
  Square,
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
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import {
  CLIENT_BTN_SECONDARY,
  CLIENT_DIVIDER,
  CLIENT_INPUT,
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

interface Props {
  draft: ClientProfile
  clientProjects: Project[]
  clientAssets: LibraryItem[]
  focusInstruction: string
  onFocusInstructionChange: (value: string) => void
  onRunAnalysis: () => void
  onGoToCases: () => void
  onStartProjectFromTheme: (preset: Partial<CreateProjectInput>) => void
}

export const ClientAnalysisTab: React.FC<Props> = ({
  draft,
  clientProjects,
  clientAssets,
  focusInstruction,
  onFocusInstructionChange,
  onRunAnalysis,
  onGoToCases,
  onStartProjectFromTheme
}) => {
  const {
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    cancelActiveRun,
    openAgentWithClient
  } = useWorkspaceStore()

  const isAnalyzingThis = Boolean(
    isAgentRunning && activeRunMeta?.source === 'client' && activeRunMeta.clientId === draft.id
  )

  const oursCount = draft.pastCases.filter((c) => c.ownership === 'ours').length
  const extCount = draft.pastCases.filter((c) => c.ownership === 'external').length
  const inhouseCount = draft.pastCases.filter((c) => c.ownership === 'inhouse').length
  const analysis = draft.brandAnalysis

  return (
    <div className="max-w-[1060px] mx-auto px-6 py-7 space-y-7 selectable">
      {/* Context Readiness & Controls Strip */}
      <div className={`pb-5 border-b ${CLIENT_DIVIDER} space-y-3.5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>
              过往案例 <strong className="text-zinc-900 dark:text-zinc-100">{draft.pastCases.length}</strong>
              <span className="text-zinc-400 ml-1">
                （我方 {oursCount} / 别家 {extCount}
                {inhouseCount > 0 ? ` / 自办 ${inhouseCount}` : ''}）
              </span>
            </span>
            <span>
              决策人 <strong className="text-zinc-900 dark:text-zinc-100">{draft.stakeholders.length}</strong>
            </span>
            <span>
              红线 <strong className="text-zinc-900 dark:text-zinc-100">{draft.redlines.length}</strong>
            </span>
            <span>
              项目 <strong className="text-zinc-900 dark:text-zinc-100">{clientProjects.length}</strong>
            </span>
            <span>
              参考资产{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {clientAssets.length + draft.referenceLinks.length}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ModelSwitcher compact />
            <button
              type="button"
              onClick={() =>
                openAgentWithClient(
                  draft.id,
                  `基于「${draft.name}」的品牌档案、我方与别家的过往案例，请帮我深入分析该品牌的线下策略机会。`
                )
              }
              className={CLIENT_BTN_SECONDARY}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              在 Agent 中深聊
            </button>
          </div>
        </div>

        {/* Optional Custom Focus Instruction */}
        <div className="flex items-center gap-2">
          <input
            value={focusInstruction}
            onChange={(e) => onFocusInstructionChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && !isAgentRunning) {
                e.preventDefault()
                onRunAnalysis()
              }
            }}
            placeholder="可选：输入本次分析重点（例如：下次 Q2 快闪如何避开别家做过的套路并打动创始人？）"
            className={`${CLIENT_INPUT} flex-1 h-8 py-0`}
          />
          {isAnalyzingThis && (
            <button
              type="button"
              onClick={() => void cancelActiveRun()}
              className={`${CLIENT_BTN_SECONDARY} h-8 py-0 shrink-0 text-rose-600 dark:text-rose-400`}
            >
              <Square className="w-3 h-3 fill-current" />
              中止
            </button>
          )}
        </div>

        {/* Live Progress Indicator */}
        {isAnalyzingThis && (
          <div className="flex items-center gap-2 text-[12px] text-[#225d4e] dark:text-emerald-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="truncate">
              {latestLiveStatus?.text || '正在综合分析品牌 DNA 与全部过往案例…'}
            </span>
          </div>
        )}
      </div>

      {/* Empty State */}
      {!analysis ? (
        <div className="py-16 text-center space-y-4">
          <Sparkles className="w-6 h-6 mx-auto text-zinc-300 dark:text-zinc-600" />
          <div className="space-y-1.5 max-w-[520px] mx-auto">
            <h3 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
              尚未生成「{draft.name}」全局品牌洞察
            </h3>
            <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              点击右上角「生成全局分析」，AI 将综合品牌档案、决策人偏好、红线、所有过往案例（我方与别家）及参考资料，提炼打法规律、雷同预警与下次提案破局方向，并自动同步至后续所有项目上下文。
            </p>
          </div>
          {draft.pastCases.length === 0 && (
            <button type="button" onClick={onGoToCases} className={CLIENT_BTN_SECONDARY}>
              先去录入 1–2 个过往案例
            </button>
          )}
        </div>
      ) : (
        /* ==================== STRUCTURED EDITORIAL REPORT ==================== */
        <div className="space-y-8">
          {/* Executive Summary */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                <h3 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
                  品牌线下全局总评
                </h3>
              </div>
              <span className="text-[11px] text-zinc-400 tabular-nums">
                {PROVIDER_LABELS[analysis.providerUsed] || analysis.providerUsed} ·{' '}
                {formatShortTime(analysis.generatedAt)}
              </span>
            </div>

            {analysis.focusInstruction && (
              <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                分析聚焦：{analysis.focusInstruction}
              </div>
            )}

            <p className="text-[13.5px] text-zinc-800 dark:text-zinc-200 leading-[1.75] border-l-2 border-[#225d4e] dark:border-emerald-400 pl-4 py-0.5">
              {analysis.executiveSummary}
            </p>
          </section>

          {/* 2x2 Strategic Insights Matrix (Clean Hairline Sections, Zero Heavy Card Shadows) */}
          <section className={`pt-6 border-t ${CLIENT_DIVIDER} grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-7`}>
            <InsightColumn
              icon={<Target className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />}
              title="品牌活动演进与打法规律"
              items={analysis.brandPatternInsights}
              dotClass="bg-zinc-400 dark:bg-zinc-500"
            />
            <InsightColumn
              icon={<CheckCircle2 className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />}
              title="历史已验证的高好评打法"
              items={analysis.whatWorked}
              dotClass="bg-[#225d4e] dark:bg-emerald-400"
            />
            <InsightColumn
              icon={<AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
              title="踩坑教训 & 别家雷同预警"
              items={analysis.pitfallsAndSaturation}
              dotClass="bg-amber-500"
            />
            <InsightColumn
              icon={<Lightbulb className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />}
              title="体验空白与差异化破局机会"
              items={analysis.opportunityGaps}
              dotClass="bg-[#225d4e] dark:bg-emerald-400"
            />
          </section>

          {/* Execution, Stakeholder Pitch & Competitor Diff */}
          <section className={`pt-6 border-t ${CLIENT_DIVIDER} grid grid-cols-1 lg:grid-cols-3 gap-8`}>
            <InsightColumn
              icon={<Users className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />}
              title="决策人提案拿单策略"
              items={analysis.stakeholderPitchStrategy}
              dotClass="bg-[#225d4e] dark:bg-emerald-400"
            />
            <InsightColumn
              icon={<Wallet className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />}
              title="预算分配与执行排雷建议"
              items={analysis.budgetAndExecutionAdvice}
              dotClass="bg-zinc-400 dark:bg-zinc-500"
            />
            <InsightColumn
              icon={<Swords className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />}
              title="竞品与友商差异化提示"
              items={analysis.competitorDiffHints}
              dotClass="bg-zinc-400 dark:bg-zinc-500"
            />
          </section>

          {/* Recommended Next Pitch Themes */}
          {analysis.recommendedNextThemes.length > 0 && (
            <section className={`pt-6 border-t ${CLIENT_DIVIDER} space-y-3.5`}>
              <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                推荐下次提案切入方向
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analysis.recommendedNextThemes.map((theme, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl border ${CLIENT_DIVIDER} bg-white dark:bg-[#17181B] p-4 flex flex-col gap-2.5`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                        {theme.title}
                      </h4>
                      <span className="px-2 py-0.5 rounded border border-black/[0.08] dark:border-white/[0.1] text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                        {EVENT_DOMAIN_PRESETS[theme.eventType].shortLabel}
                      </span>
                    </div>

                    <p className="text-[12.5px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                      {theme.angle}
                    </p>
                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">契合理由：</span>
                      {theme.whyItFits}
                    </p>

                    <div className="mt-auto pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onStartProjectFromTheme({
                            clientId: draft.id,
                            name: theme.title,
                            eventType: theme.eventType,
                            city: draft.preferredCities[0] || '上海',
                            venueType: draft.preferredVenues[0] || '商圈室内中庭',
                            rawBriefText: `【基于「${draft.name}」全局品牌洞察立项】\n推荐主题：${theme.title}\n创意切入点：${theme.angle}\n策略契合理由：${theme.whyItFits}`
                          })
                        }
                        className={CLIENT_BTN_SECONDARY}
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        以此方向立项
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

const InsightColumn: React.FC<{
  icon: React.ReactNode
  title: string
  items: string[]
  dotClass: string
}> = ({ icon, title, items, dotClass }) => (
  <div className="space-y-2.5">
    <div className="flex items-center gap-2">
      {icon}
      <h4 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">{title}</h4>
    </div>
    {items.length === 0 ? (
      <p className="text-[12px] text-zinc-400">暂无条目</p>
    ) : (
      <ul className="space-y-2 text-[12.5px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
        {items.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2.5">
            <span className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${dotClass}`} />
            <span>{item.replace(/\*\*(.*?)\*\*/g, '$1')}</span>
          </li>
        ))}
      </ul>
    )}
  </div>
)
