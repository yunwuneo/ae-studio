import React from 'react'
import {
  ArrowRight,
  Compass,
  Download,
  FileSliders,
  FileText,
  Images,
  Layers,
  Loader2,
  Network,
  RefreshCw,
  Sparkles,
  Square
} from 'lucide-react'
import type { ClientProfile, Project, StrategySubView } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { DeckPanel } from './DeckPanel'
import { DirectionsPanel } from './DirectionsPanel'
import { MindmapPanel } from './MindmapPanel'
import { MoodboardPanel } from './MoodboardPanel'
import { OutlinePanel } from './OutlinePanel'

interface StrategyLabViewProps {
  project: Project
  client?: ClientProfile
}

const SUB_VIEWS: Array<{ key: StrategySubView; label: string; icon: React.ReactNode }> = [
  { key: 'directions', label: '策略方向', icon: <Compass className="w-3.5 h-3.5" /> },
  { key: 'mindmap', label: '思维导图', icon: <Network className="w-3.5 h-3.5" /> },
  { key: 'moodboard', label: '灵感板', icon: <Images className="w-3.5 h-3.5" /> },
  { key: 'deck', label: 'PPT 大纲', icon: <FileSliders className="w-3.5 h-3.5" /> },
  { key: 'outline', label: '文字大纲', icon: <FileText className="w-3.5 h-3.5" /> }
]

export const StrategyLabView: React.FC<StrategyLabViewProps> = ({ project, client }) => {
  const {
    strategySubView,
    setStrategySubView,
    setActiveStage,
    runAgentTask,
    cancelActiveRun,
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    exportProject
  } = useWorkspaceStore()

  const showLiveBar = Boolean(
    isAgentRunning && (!activeRunMeta || activeRunMeta.projectId === project.id)
  )
  const hasStrategies = project.strategies.length > 0
  const hasExecution = project.execution.budgetItems.length > 0

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#141518]">
      {/* Slim Sub-toolbar: View Switcher + One Clear Primary Next Step */}
      <div className="px-5 py-2 border-b border-black/[0.07] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-white/85 dark:bg-[#17181C]">
        {/* Segmented Control */}
        <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.04] dark:border-white/[0.05]">
          {SUB_VIEWS.map((v) => {
            const active = strategySubView === v.key
            return (
              <button
                key={v.key}
                onClick={() => setStrategySubView(v.key)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] transition-all whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-semibold shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {v.icon}
                <span>{v.label}</span>
              </button>
            )
          })}
        </div>

        {/* Right Actions: Demote destructive regenerate, highlight true forward CTA */}
        <div className="flex items-center gap-1.5 shrink-0">
          {hasStrategies ? (
            <>
              <button
                type="button"
                disabled={isAgentRunning}
                onClick={() =>
                  void runAgentTask({ projectId: project.id, capability: 'strategy_research' })
                }
                title="重新生成 3 套策略方向"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#202228] hover:border-black/20 dark:hover:border-white/25 disabled:opacity-45 text-[12px] text-zinc-600 dark:text-zinc-300 transition-colors whitespace-nowrap"
              >
                {isAgentRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                重新生成
              </button>

              <button
                type="button"
                onClick={() => void exportProject('pptx')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#202228] hover:border-black/20 dark:hover:border-white/25 text-[12px] text-zinc-700 dark:text-zinc-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                导出 PPTX
              </button>

              <button
                type="button"
                disabled={isAgentRunning}
                onClick={() => {
                  if (hasExecution) {
                    setActiveStage('execution')
                  } else {
                    void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12px] font-medium shadow-xs transition-colors whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{hasExecution ? '进入报价与物料' : '生成报价与物料'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isAgentRunning}
              onClick={() =>
                void runAgentTask({ projectId: project.id, capability: 'strategy_research' })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12px] font-medium shadow-xs transition-colors whitespace-nowrap"
            >
              {isAgentRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              生成多套策略
            </button>
          )}
        </div>
      </div>

      {showLiveBar && (
        <div className="shrink-0 px-5 py-2 border-b border-[#225d4e]/15 bg-[#225d4e]/[0.05] dark:bg-emerald-500/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 text-[12px] text-zinc-700 dark:text-zinc-100">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#225d4e] dark:text-emerald-300 shrink-0" />
            <span className="truncate">{latestLiveStatus?.text || 'Agent 正在执行策略调研…'}</span>
          </div>
          <button
            type="button"
            onClick={() => void cancelActiveRun()}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10 shrink-0"
          >
            <Square className="w-2.5 h-2.5 fill-current" />
            中止
          </button>
        </div>
      )}

      {/* Active Strategy Sub-view */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {strategySubView === 'directions' && <DirectionsPanel project={project} />}
        {strategySubView === 'mindmap' && <MindmapPanel project={project} />}
        {strategySubView === 'moodboard' && <MoodboardPanel project={project} />}
        {strategySubView === 'deck' && <DeckPanel project={project} />}
        {strategySubView === 'outline' && <OutlinePanel project={project} client={client} />}
      </div>
    </div>
  )
}
