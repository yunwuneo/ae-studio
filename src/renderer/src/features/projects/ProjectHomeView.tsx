import React, { useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  FolderOpen,
  MessageSquare,
  SlidersHorizontal,
  Trash2
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type {
  ClientProfile,
  ExecutionSubView,
  Project,
  StrategySubView
} from '@shared/types'
import { ConfirmAlert } from '../../components/ui/ConfirmAlert'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { TickMeter } from '../../components/ui/TickMeter'
import { shortcut } from '../../components/ui/shortcut'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { ProjectParamsDrawer } from './ProjectParamsDrawer'
import {
  PROJECT_STAGE_META,
  type StageProgress,
  formatWanAmount,
  formatWanRange,
  getDaysLeft,
  getEstimatedBudgetTotals,
  getProjectProgress
} from './projectProgress'

const STRATEGY_LINKS: Array<{ value: StrategySubView; label: string }> = [
  { value: 'directions', label: '方案方向' },
  { value: 'mindmap', label: '思维导图' },
  { value: 'moodboard', label: '灵感板' },
  { value: 'deck', label: 'PPT' },
  { value: 'outline', label: '大纲' }
]

const EXECUTION_LINKS: Array<{ value: ExecutionSubView; label: string }> = [
  { value: 'budget', label: '报价' },
  { value: 'materials', label: '物料' },
  { value: 'timeline', label: '倒排' }
]

function parseLocalDate(targetDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetDate.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(year, month - 1, day)
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null
  }
  return parsed
}

function formatMonthDay(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function getStatusToneClasses(stage: StageProgress): { dot: string; text: string } {
  if (stage.tone === 'danger' && stage.state !== 'todo') {
    return {
      dot: 'bg-[var(--ae-meter-danger)]',
      text: 'text-rose-600 dark:text-rose-400'
    }
  }
  if (stage.tone === 'warn' && stage.state !== 'todo') {
    return {
      dot: 'bg-[var(--ae-meter-warn)]',
      text: 'text-amber-700 dark:text-amber-300'
    }
  }
  if (stage.state === 'done') {
    return {
      dot: 'bg-[var(--ae-meter-fill)]',
      text: 'text-[#225d4e] dark:text-[#5cb89e]'
    }
  }
  if (stage.state === 'current' || stage.state === 'partial') {
    return {
      dot: 'bg-[var(--ae-meter-active)]',
      text: 'text-zinc-600 dark:text-zinc-300'
    }
  }
  return {
    dot: 'bg-[var(--ae-meter-track)]',
    text: 'text-zinc-400 dark:text-zinc-500'
  }
}

export interface ProjectHomeViewProps {
  project: Project
  client?: ClientProfile
}

export const ProjectHomeView: React.FC<ProjectHomeViewProps> = ({ project, client }) => {
  const {
    platform,
    openClient,
    openAgentWithProject,
    deleteProject,
    setNavSection,
    setActiveStage,
    setStrategySubView,
    setExecutionSubView,
    notify
  } = useWorkspaceStore()

  const [paramsOpen, setParamsOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const progress = useMemo(() => getProjectProgress(project), [project])
  const budgetTotals = useMemo(() => getEstimatedBudgetTotals(project), [project])
  const daysLeft = useMemo(() => getDaysLeft(project.targetDate), [project.targetDate])
  const eventDate = useMemo(() => parseLocalDate(project.targetDate), [project.targetDate])

  const nextMilestone = useMemo(() => {
    if (!eventDate || project.execution.milestones.length === 0) return null
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const upcoming = project.execution.milestones
      .filter((m) => Number.isFinite(m.daysBeforeEvent))
      .map((m) => {
        const dt = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate())
        dt.setDate(dt.getDate() - m.daysBeforeEvent)
        return { milestone: m, date: dt }
      })
      .filter((entry) => entry.date.getTime() >= today.getTime())
      .sort((a, b) => a.date.getTime() - b.date.getTime())
    return upcoming[0] ?? null
  }, [eventDate, project.execution.milestones])

  const isEmptyProject =
    progress.doneCount === 0 && progress.stages.every((stage) => stage.fraction === 0)
  const allDone = progress.currentStage === null

  const metaParts: React.ReactNode[] = []
  if (client) {
    metaParts.push(
      <button
        key="client"
        type="button"
        onClick={() => openClient(client.id)}
        className="inline-flex items-center gap-0.5 text-zinc-600 dark:text-zinc-300 hover:text-[#225d4e] dark:hover:text-[#5cb89e] transition-colors"
      >
        <span>{client.name}</span>
        <ArrowUpRight className="w-3 h-3 shrink-0" />
      </button>
    )
  }
  metaParts.push(
    <span key="type">{EVENT_DOMAIN_PRESETS[project.eventType].shortLabel}</span>
  )
  if (project.city.trim()) {
    metaParts.push(<span key="city">{project.city.trim()}</span>)
  }
  if (project.venueType.trim()) {
    metaParts.push(<span key="venue">{project.venueType.trim()}</span>)
  }
  if (project.venueAreaSqm > 0) {
    metaParts.push(<span key="area">{project.venueAreaSqm} ㎡</span>)
  }

  const countdownValue =
    daysLeft === null
      ? '未定'
      : daysLeft < 0
        ? `已结束 ${Math.abs(daysLeft)} 天`
        : daysLeft === 0
          ? '今天开展'
          : `D-${daysLeft}`

  const countdownValueClass =
    daysLeft !== null && daysLeft >= 0 && daysLeft <= 7
      ? 'text-amber-700 dark:text-amber-300'
      : 'text-zinc-900 dark:text-zinc-100'

  const hasStrategyCounts =
    project.mindmap.nodes.length > 0 ||
    project.references.length > 0 ||
    project.deckSlides.length > 0

  const handleConfirmDelete = async (): Promise<void> => {
    if (deleting) return
    setDeleting(true)
    try {
      await deleteProject(project.id)
      setDeleteOpen(false)
      setNavSection('projects')
    } catch (err) {
      notify(err instanceof Error ? err.message : '删除项目失败', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-[#F7F7F5] dark:bg-[#111214]">
      <div className="mx-auto w-full max-w-[920px] px-10 pt-10 pb-16">
        {/* A1 Meta */}
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
          {metaParts.map((part, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && (
                <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600">
                  ·
                </span>
              )}
              {part}
            </React.Fragment>
          ))}
        </div>

        {/* A2 Title & Ghost Actions */}
        <div className="mt-1.5 flex items-start justify-between gap-6">
          <h1 className="min-w-0 text-[26px] font-semibold tracking-[-0.022em] leading-tight text-zinc-900 dark:text-zinc-50 line-clamp-2">
            {project.name}
          </h1>

          <div className="flex items-center gap-1 shrink-0 pt-1">
            <button
              type="button"
              onClick={() => setParamsOpen(true)}
              className="ae-press h-8 px-2.5 rounded-lg text-[12.5px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>编辑参数</span>
            </button>

            <button
              type="button"
              onClick={() => openAgentWithProject(project.id)}
              className="ae-press h-8 px-2.5 rounded-lg text-[12.5px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>在 Agent 中对话</span>
            </button>

            <OverflowMenu
              label="项目更多操作"
              items={[
                {
                  id: 'open-folder',
                  label: '打开本地目录',
                  icon: <FolderOpen className="w-3.5 h-3.5" />,
                  onSelect: () => void window.aeStudio.openProjectFolder(project.id)
                },
                {
                  id: 'delete-project',
                  label: '删除项目',
                  icon: <Trash2 className="w-3.5 h-3.5" />,
                  danger: true,
                  dividerBefore: true,
                  onSelect: () => setDeleteOpen(true)
                }
              ]}
            />
          </div>
        </div>

        {/* A3 Facts Strip (only horizontal hairline on the page) */}
        <div className="mt-6 pt-5 border-t border-black/[0.07] dark:border-white/[0.08] flex flex-wrap gap-x-10 gap-y-4">
          <div>
            <div className={`text-[15px] font-medium tabular-nums ${countdownValueClass}`}>
              {countdownValue}
            </div>
            <div className="mt-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {eventDate ? `${formatMonthDay(eventDate)}开展` : '开展日期'}
            </div>
          </div>

          <div>
            <div className="text-[15px] font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
              {project.budgetMax > 0 || project.budgetMin > 0
                ? formatWanRange(project.budgetMin, project.budgetMax)
                : '未定'}
            </div>
            <div className="mt-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
              目标预算
            </div>
          </div>

          {budgetTotals.hasBudgetItems && (
            <div>
              <div className="text-[15px] font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                <span>{formatWanRange(budgetTotals.minYuan, budgetTotals.maxYuan)}</span>
                {budgetTotals.hasBudgetCap && (
                  <span
                    className={`ml-1.5 text-[13px] font-normal ${
                      budgetTotals.isOverBudget
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[#225d4e] dark:text-[#5cb89e]'
                    }`}
                  >
                    · {budgetTotals.isOverBudget ? '超支' : '余量'}{' '}
                    {formatWanAmount(
                      budgetTotals.isOverBudget ? budgetTotals.overYuan : budgetTotals.marginYuan
                    )}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                估算
              </div>
            </div>
          )}

          {nextMilestone && (
            <div className="min-w-0">
              <div className="text-[15px] font-medium text-zinc-900 dark:text-zinc-100 truncate max-w-[180px]">
                {nextMilestone.milestone.title}
              </div>
              <div className="mt-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                {formatMonthDay(nextMilestone.date)}
                {nextMilestone.milestone.ownerRole
                  ? ` · ${nextMilestone.milestone.ownerRole}`
                  : ''}
              </div>
            </div>
          )}
        </div>

        {/* B Status Overview (Single Primary CTA on the page) */}
        <div className="mt-9 flex items-center gap-5">
          <TickMeter
            size="lg"
            steps={progress.tickSteps}
            fractions={progress.stages.map((s) => s.fraction)}
            activeIndex={progress.activeIndex}
            center={<span>{progress.doneCount}/3</span>}
          />

          <div className="flex-1 min-w-0">
            <div className="text-[12.5px] font-medium">
              {allDone ? (
                <span className="text-[#225d4e] dark:text-[#5cb89e]">全部就绪</span>
              ) : isEmptyProject ? (
                <span className="text-zinc-500 dark:text-zinc-400">待开始</span>
              ) : progress.currentStage ? (
                <span className="text-zinc-700 dark:text-zinc-300">
                  进行中 ·{' '}
                  <span className="font-mono text-[11.5px] tabular-nums">
                    {PROJECT_STAGE_META[progress.currentStage].index}
                  </span>{' '}
                  {PROJECT_STAGE_META[progress.currentStage].label}
                </span>
              ) : null}
            </div>
            <p
              className={`mt-1 text-[15px] leading-[1.55] line-clamp-2 ${
                progress.headlineTone === 'danger'
                  ? 'text-rose-700 dark:text-rose-300'
                  : progress.headlineTone === 'warn'
                    ? 'text-amber-800 dark:text-amber-200'
                    : 'text-zinc-800 dark:text-zinc-200'
              }`}
            >
              {progress.headline}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveStage(progress.cta.stage)}
            className="ae-btn-primary h-9 px-4 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <span>{progress.cta.label}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* C Three-Step Vertical Rail Entry */}
        <div className="mt-10 relative">
          {progress.stages.map((stage, idx) => {
            const meta = PROJECT_STAGE_META[stage.stage]
            const statusTone = getStatusToneClasses(stage)
            const isLast = idx === progress.stages.length - 1
            const dimStep = isEmptyProject && idx > 0

            const node =
              stage.state === 'done' ? (
                <span className="w-[18px] h-[18px] rounded-full bg-[var(--ae-meter-fill)] grid place-items-center">
                  <Check
                    className="w-3 h-3 text-white dark:text-[#111214]"
                    strokeWidth={3}
                  />
                </span>
              ) : stage.state === 'current' && stage.fraction > 0 ? (
                <TickMeter
                  pxSize={18}
                  continuousFraction={stage.fraction}
                  steps={[{ label: meta.label, done: false, tone: stage.tone }]}
                />
              ) : stage.state === 'current' ? (
                <span className="w-[18px] h-[18px] rounded-full border-2 border-[var(--ae-meter-fill)] bg-[var(--ae-bg)] grid place-items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--ae-meter-fill)]" />
                </span>
              ) : (
                <span className="w-[18px] h-[18px] rounded-full border-[1.5px] border-[var(--ae-meter-track-hover)] bg-[var(--ae-bg)]" />
              )

            return (
              <div
                key={stage.stage}
                role="button"
                tabIndex={0}
                onClick={() => setActiveStage(stage.stage)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setActiveStage(stage.stage)
                  }
                }}
                className="group relative -mx-3 px-3 py-4 rounded-[12px] grid grid-cols-[18px_1fr_auto] gap-x-4 text-left cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:outline-[#225d4e]/40 transition-colors"
              >
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-[calc(12px+8px)] top-[38px] bottom-[-16px] w-[2px] rounded-full transition-colors ${
                      stage.state === 'done'
                        ? 'bg-[var(--ae-meter-fill)]'
                        : 'bg-[var(--ae-meter-track)]'
                    }`}
                  />
                )}

                {/* Column 1: Node */}
                <div className="relative z-10 mt-[2px] flex items-start justify-center">
                  {node}
                </div>

                {/* Column 2: Stage Content */}
                <div className="min-w-0">
                  <div
                    className={`transition-opacity duration-150 ${
                      dimStep ? 'opacity-60 group-hover:opacity-100' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="font-mono text-[11.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {meta.index}
                      </span>
                      <span className="text-[15px] font-semibold tracking-[-0.01em] text-zinc-900 dark:text-zinc-100">
                        {meta.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11.5px] tabular-nums ${statusTone.text}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusTone.dot}`} />
                        <span>{stage.statusText}</span>
                      </span>
                    </div>

                    <div className="mt-1 text-[13px] leading-[1.55] text-zinc-500 dark:text-zinc-400 max-w-[600px] tabular-nums">
                      <p className="line-clamp-2">{stage.summary}</p>
                      {stage.stage === 'strategy' && hasStrategyCounts && (
                        <p className="mt-0.5 text-[12.5px] text-zinc-500/90 dark:text-zinc-400/90">
                          思维导图 {project.mindmap.nodes.length} 节点 · 灵感板{' '}
                          {project.references.length} 张 · PPT {project.deckSlides.length} 页
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Sub-view micro links */}
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-zinc-500 dark:text-zinc-400">
                    {stage.stage === 'brief' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setParamsOpen(true)
                        }}
                        className="hover:text-[#225d4e] dark:hover:text-[#5cb89e] hover:underline underline-offset-4 decoration-1 transition-colors"
                      >
                        基础参数
                      </button>
                    )}

                    {stage.stage === 'strategy' &&
                      STRATEGY_LINKS.map((link, linkIdx) => (
                        <React.Fragment key={link.value}>
                          {linkIdx > 0 && (
                            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600">
                              ·
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setStrategySubView(link.value)
                              setActiveStage('strategy')
                            }}
                            className="hover:text-[#225d4e] dark:hover:text-[#5cb89e] hover:underline underline-offset-4 decoration-1 transition-colors"
                          >
                            {link.label}
                          </button>
                        </React.Fragment>
                      ))}

                    {stage.stage === 'execution' &&
                      EXECUTION_LINKS.map((link, linkIdx) => (
                        <React.Fragment key={link.value}>
                          {linkIdx > 0 && (
                            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600">
                              ·
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setExecutionSubView(link.value)
                              setActiveStage('execution')
                            }}
                            className="hover:text-[#225d4e] dark:hover:text-[#5cb89e] hover:underline underline-offset-4 decoration-1 transition-colors"
                          >
                            {link.label}
                          </button>
                        </React.Fragment>
                      ))}
                  </div>
                </div>

                {/* Column 3: Shortcut & Chevron */}
                <div className="flex items-center gap-2 self-center shrink-0">
                  <kbd className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500 px-1.5 py-px rounded-[5px] bg-black/[0.04] dark:bg-white/[0.06]">
                    {shortcut(platform, meta.key)}
                  </kbd>
                  <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600 group-hover:text-zinc-500 dark:group-hover:text-zinc-300 group-hover:translate-x-0.5 transition-[color,transform] duration-150" />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <ProjectParamsDrawer
        project={project}
        open={paramsOpen}
        onClose={() => setParamsOpen(false)}
      />

      <ConfirmAlert
        open={deleteOpen}
        title={`删除「${project.name}」？`}
        description="项目目录与全部产出将被移除，无法撤销。"
        confirmLabel={deleting ? '删除中…' : '删除'}
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteOpen(false)
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
