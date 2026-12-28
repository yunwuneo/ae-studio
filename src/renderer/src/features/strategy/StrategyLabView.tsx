import React from 'react'
import {
  ArrowRight,
  Download,
  FileText,
  Layers,
  Maximize2,
  RefreshCw,
  Sparkles,
  Square
} from 'lucide-react'
import type { ClientProfile, Project, StrategySubView } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { isFullScreenProgressCapability, useWorkspaceStore } from '../../store/useWorkspaceStore'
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

  const isThisStrategyGenerating = Boolean(
    isAgentRunning &&
      activeRunMeta?.projectId === project.id &&
      activeRunMeta?.capability === 'strategy_research'
  )
  const showLiveBar = Boolean(
    isAgentRunning &&
      activeRunMeta?.projectId === project.id &&
      (activeRunMeta.capability === 'strategy_research' ||
        activeRunMeta.capability === 'creative_refine' ||
        activeRunMeta.capability === 'visual_generate')
  )
  const canExpandProgress = Boolean(
    activeRunMeta && isFullScreenProgressCapability(activeRunMeta.capability)
  )
  const hasStrategies = project.strategies.length > 0
  const hasExecution = project.execution.budgetItems.length > 0

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Sub-toolbar (Single Primary CTA) */}
      <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3 bg-white/85 dark:bg-[#141518] backdrop-blur-sm">
        <SegmentedControl
          ariaLabel="策略工坊视图"
          value={strategySubView}
          onChange={setStrategySubView}
          options={SUB_VIEWS.map((v) => ({
            value: v.key,
            label: v.label,
            count:
              v.key === 'directions' && project.strategies.length > 0
                ? project.strategies.length
                : v.key === 'moodboard' && project.references.length > 0
                  ? project.references.length
                  : v.key === 'deck' && project.deckSlides.length > 0
                    ? project.deckSlides.length
                    : undefined
          }))}
        />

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
                className="ae-btn-primary group h-7 px-3 rounded-lg disabled:opacity-45 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{hasExecution ? '报价与物料' : '拆解报价物料'}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isAgentRunning}
              onClick={() =>
                void runAgentTask({ projectId: project.id, capability: 'strategy_research' })
              }
              className="ae-btn-primary h-7 px-3 rounded-lg disabled:opacity-45 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isThisStrategyGenerating ? '正在生成…' : '生成多套策略'}</span>
            </button>
          )}
        </div>
      </div>

      {showLiveBar && (
        <div className="shrink-0 px-5 py-2 border-b border-black/[0.06] dark:border-white/[0.07] bg-white/75 dark:bg-[#17181B] flex items-center justify-between gap-3 text-[12px] text-zinc-600 dark:text-zinc-300">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex w-3 h-3 items-center justify-center shrink-0">
              <span className="absolute inset-0 rounded-full bg-[#225d4e]/50 dark:bg-emerald-400/50 ae-pulse-ring" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400" />
            </span>
            <span className="truncate">{latestLiveStatus?.text || '正在执行策略调研…'}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {canExpandProgress && (
              <button
                type="button"
                onClick={() => setTaskProgressMinimized(false)}
                className="ae-press inline-flex items-center gap-1 text-[11.5px] text-[#225d4e] dark:text-emerald-300 hover:underline"
              >
                <Maximize2 className="w-3 h-3" />
                展开进度
              </button>
            )}
            <button
              type="button"
              onClick={() => void cancelActiveRun()}
              className="ae-press inline-flex items-center gap-1 text-[11.5px] text-zinc-400 hover:text-rose-500"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              中止
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden">
        <div key={strategySubView} className="h-full w-full ae-view-enter">
          {strategySubView === 'directions' && <DirectionsPanel project={project} />}
          {strategySubView === 'mindmap' && <MindmapPanel project={project} />}
          {strategySubView === 'moodboard' && <MoodboardPanel project={project} />}
          {strategySubView === 'deck' && <DeckPanel project={project} />}
          {strategySubView === 'outline' && <OutlinePanel project={project} client={client} />}
        </div>
      </div>
    </div>
  )
}
