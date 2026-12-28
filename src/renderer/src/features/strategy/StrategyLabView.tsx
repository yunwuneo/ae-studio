import React from 'react'
import {
  ArrowRight,
  Download,
  FileText,
  Layers,
  Loader2,
  Maximize2,
  RefreshCw,
  Sparkles,
  Square
} from 'lucide-react'
import type { ClientProfile, Project, StrategySubView } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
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

const SUB_VIEWS: Array<{ key: StrategySubView; label: string }> = [
  { key: 'directions', label: '方向' },
  { key: 'mindmap', label: '导图' },
  { key: 'moodboard', label: '灵感板' },
  { key: 'deck', label: 'PPT' },
  { key: 'outline', label: '大纲' }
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
    setTaskProgressMinimized,
    exportProject
  } = useWorkspaceStore()

  const showLiveBar = Boolean(
    isAgentRunning && (!activeRunMeta || activeRunMeta.projectId === project.id)
  )
  const hasStrategies = project.strategies.length > 0
  const hasExecution = project.execution.budgetItems.length > 0

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Sub-toolbar (Single Primary CTA) */}
      <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3 bg-white/80 dark:bg-[#141518]">
        <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[12px]">
          {SUB_VIEWS.map((v) => {
            const active = strategySubView === v.key
            return (
              <button
                key={v.key}
                type="button"
                onClick={() => setStrategySubView(v.key)}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {v.label}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasStrategies ? (
            <>
              <OverflowMenu
                label="策略工坊更多操作"
                items={[
                  {
                    id: 'regen',
                    label: '重新生成 3 套策略',
                    icon: <RefreshCw className="w-3.5 h-3.5" />,
                    disabled: isAgentRunning,
                    onSelect: () =>
                      void runAgentTask({ projectId: project.id, capability: 'strategy_research' })
                  },
                  {
                    id: 'export-pptx',
                    label: '导出 PPT 提案 (.pptx)',
                    icon: <Download className="w-3.5 h-3.5" />,
                    dividerBefore: true,
                    onSelect: () => void exportProject('pptx')
                  },
                  {
                    id: 'export-md',
                    label: '导出方案大纲 (.md)',
                    icon: <FileText className="w-3.5 h-3.5" />,
                    onSelect: () => void exportProject('md')
                  }
                ]}
              />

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
                className="h-7 px-3 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{hasExecution ? '报价与物料' : '拆解报价物料'}</span>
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
              className="h-7 px-3 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {isAgentRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>生成策略方向</span>
            </button>
          )}
        </div>
      </div>

      {showLiveBar && (
        <div className="shrink-0 px-5 py-2 border-b border-black/[0.06] dark:border-white/[0.07] bg-white/70 dark:bg-[#17181B] flex items-center justify-between gap-3 text-[12px] text-zinc-600 dark:text-zinc-300">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#225d4e] dark:text-emerald-400 shrink-0" />
            <span className="truncate">{latestLiveStatus?.text || '正在执行策略调研…'}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setTaskProgressMinimized(false)}
              className="inline-flex items-center gap-1 text-[11.5px] text-[#225d4e] dark:text-emerald-300 hover:underline"
            >
              <Maximize2 className="w-3 h-3" />
              展开进度
            </button>
            <button
              type="button"
              onClick={() => void cancelActiveRun()}
              className="inline-flex items-center gap-1 text-[11.5px] text-zinc-400 hover:text-rose-500"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              中止
            </button>
          </div>
        </div>
      )}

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
