import React, { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  FileUp,
  Lock,
  Maximize2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  X
} from 'lucide-react'
import {
  formatBudgetDisplay,
  reconcileProjectFromAllAlignmentQuestions,
  reconcileProjectFromQuestion
} from '@shared/briefSync'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { AlignmentQuestion, Project } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { ProjectParamsDrawer } from '../projects/ProjectParamsDrawer'
import { AlignmentCardDeck } from './AlignmentCardDeck'

interface BriefViewProps {
  project: Project
}

type BriefTab = 'alignment' | 'decoded' | 'source'

function isAutoAttachmentPlaceholder(rawText: string): boolean {
  const trimmed = rawText.trim()
  if (!trimmed) return true
  const lines = trimmed
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
  return lines.length > 0 && lines.every((l) => /^\[已归档.*\]$/.test(l))
}

function renderFormattedBullet(text: string): React.ReactNode {
  const match = text.match(/^([^：:]{2,26})([：:])\s*(.+)$/)
  if (!match) return text
  const [, head, sep, rest] = match
  return (
    <>
      <span className="font-medium text-zinc-900 dark:text-zinc-100">
        {head}
        {sep}
      </span>
      <span>
        {sep === ':' ? ' ' : ''}
        {rest}
      </span>
    </>
  )
}

export const BriefView: React.FC<BriefViewProps> = ({ project }) => {
  const {
    updateProject,
    runAgentTask,
    cancelActiveRun,
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    setTaskProgressMinimized,
    setActiveStage,
    notify
  } = useWorkspaceStore()

  const [rawDraft, setRawDraft] = useState(project.brief.rawText)
  const [privateDraft, setPrivateDraft] = useState(project.brief.privateNotes)
  const [activeTab, setActiveTab] = useState<BriefTab>('alignment')
  const [focusQuestionId, setFocusQuestionId] = useState<string | null>(null)
  const [drawerMode, setDrawerMode] = useState<'params' | 'risks' | null>(null)
  const [showPrivateNotes, setShowPrivateNotes] = useState(
    Boolean(project.brief.privateNotes.trim())
  )
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  const dragCounterRef = useRef(0)

  useEffect(() => {
    setRawDraft(project.brief.rawText)
    setPrivateDraft(project.brief.privateNotes)
  }, [project.id, project.brief.rawText, project.brief.privateNotes])

  useEffect(() => {
    setActiveTab('alignment')
    setDrawerMode(null)
    setShowPrivateNotes(Boolean(project.brief.privateNotes.trim()))
  }, [project.id])

  const preset = EVENT_DOMAIN_PRESETS[project.eventType]
  const decoded = project.brief.decoded
  const questions = project.brief.alignmentQuestions
  const handledCount = questions.filter(
    (q) => q.status === 'answered' || q.status === 'ask_client'
  ).length
  const pendingCount = questions.length - handledCount

  const isThisProjectRunning = Boolean(
    isAgentRunning &&
      activeRunMeta?.projectId === project.id &&
      activeRunMeta?.capability === 'brief_decode'
  )
  const canDecode = rawDraft.trim().length > 0 || project.brief.attachments.length > 0

  const commitBriefText = async (): Promise<void> => {
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project
    if (rawDraft !== latest.brief.rawText || privateDraft !== latest.brief.privateNotes) {
      await updateProject({
        ...latest,
        brief: {
          ...latest.brief,
          rawText: rawDraft,
          privateNotes: privateDraft
        }
      })
    }
  }

  const appendImportedResult = async (res: {
    canceled?: boolean
    fileName?: string
    filePath?: string
    extractedText?: string
    parseNote?: string
  }): Promise<void> => {
    if (res.canceled || !res.fileName) return
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project
    const baseText = latest.brief.rawText.trim()
    const mergedText = [baseText, res.extractedText].filter(Boolean).join('\n\n')
    setRawDraft(mergedText)
    await updateProject({
      ...latest,
      brief: {
        ...latest.brief,
        rawText: mergedText,
        attachments: [
          ...latest.brief.attachments,
          {
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: res.fileName,
            path: res.filePath || '',
            ext: res.fileName.split('.').pop()?.toLowerCase() || '',
            addedAt: new Date().toISOString()
          }
        ]
      }
    })
    notify(res.parseNote || `已导入「${res.fileName}」`, 'success')
  }

  const handleImportFile = async (): Promise<void> => {
    await commitBriefText()
    const res = await window.aeStudio.importBriefFile(project.id)
    await appendImportedResult(res)
  }

  const handleRemoveAttachment = async (attId: string, attName: string): Promise<void> => {
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project
    const nextAttachments = latest.brief.attachments.filter((a) => a.id !== attId)
    const cleanedLines = rawDraft
      .split(/\n{2,}/)
      .filter((block) => !(block.trim().startsWith('[已归档') && block.includes(attName)))
    const nextRaw = cleanedLines.join('\n\n')
    setRawDraft(nextRaw)
    await updateProject({
      ...latest,
      brief: {
        ...latest.brief,
        rawText: nextRaw,
        attachments: nextAttachments
      }
    })
  }

  const handleDropFiles = async (e: React.DragEvent): Promise<void> => {
    e.preventDefault()
    dragCounterRef.current = 0
    setIsDraggingFile(false)
    const files = Array.from(e.dataTransfer.files || [])
    if (files.length === 0) return
    await commitBriefText()
    for (const file of files) {
      const fullPath = window.aeStudio.getPathForFile(file)
      if (!fullPath) continue
      const res = await window.aeStudio.importBriefByPath(project.id, fullPath)
      await appendImportedResult(res)
    }
  }

  const handleDecode = async (): Promise<void> => {
    await commitBriefText()
    setDrawerMode(null)
    await runAgentTask({ projectId: project.id, capability: 'brief_decode' })
  }

  const handleAddCustomQuestion = (prefillQuestion?: string): string => {
    const id = `aq-custom-${Date.now()}`
    const fresh: AlignmentQuestion = {
      id,
      category: prefillQuestion ? '缺口跟进' : 'AE 补充',
      question: prefillQuestion || '需要与客户进一步明确的关键细节',
      rationale: '前置确认可避免方案返工或后期增项',
      selectionMode: 'single',
      suggestedOptions: ['已口头确认', '待向客户确认'],
      selectedOptions: [],
      customAnswer: '',
      status: 'pending'
    }
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project
    void updateProject({
      ...latest,
      brief: {
        ...latest.brief,
        alignmentQuestions: [...latest.brief.alignmentQuestions, fresh]
      }
    })
    return id
  }

  const handleConvertGapToQuestion = (gapText: string): void => {
    const newId = handleAddCustomQuestion(`请明确：${gapText}`)
    setFocusQuestionId(newId)
    setActiveTab('alignment')
    notify('已加入人机对齐清单', 'success')
  }

  const handleRemoveQuestion = (qId: string): void => {
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project
    void updateProject({
      ...latest,
      brief: {
        ...latest.brief,
        alignmentQuestions: latest.brief.alignmentQuestions.filter((q) => q.id !== qId)
      }
    })
  }

  const updateQuestion = (
    qId: string,
    updater: (q: AlignmentQuestion) => AlignmentQuestion
  ): void => {
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project
    let updatedQuestion: AlignmentQuestion | undefined
    const nextQuestions = latest.brief.alignmentQuestions.map((q) => {
      if (q.id !== qId) return q
      updatedQuestion = updater(q)
      return updatedQuestion
    })
    const baseProject: Project = {
      ...latest,
      brief: {
        ...latest.brief,
        alignmentQuestions: nextQuestions
      }
    }
    const synced = updatedQuestion
      ? reconcileProjectFromQuestion(baseProject, updatedQuestion)
      : { project: baseProject, changed: false, changes: [] }
    void updateProject(synced.project)
    if (synced.changed) {
      notify(`已同步项目参数：${synced.changes.join(' · ')}`, 'success')
    }
  }

  const handleLockAndGenerate = async (autoGenerateStrategy: boolean): Promise<void> => {
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project
    const baseProject: Project = {
      ...latest,
      brief: {
        ...latest.brief,
        rawText: rawDraft,
        privateNotes: privateDraft,
        isAligned: true,
        alignedAt: new Date().toISOString()
      }
    }
    const synced = reconcileProjectFromAllAlignmentQuestions(baseProject)
    await updateProject(synced.project)
    if (synced.changed) {
      notify(`已将对齐澄清写入项目参数：${synced.changes.join(' · ')}`, 'success')
    }
    if (autoGenerateStrategy) {
      await runAgentTask({ projectId: project.id, capability: 'strategy_research' })
    } else {
      setActiveStage('strategy')
    }
  }

  const hasCustomRawText = !isAutoAttachmentPlaceholder(rawDraft)

  return (
    <div
      className="h-full flex flex-col overflow-hidden relative bg-[#F7F7F5] dark:bg-[#111214]"
      onDragEnter={(e) => {
        e.preventDefault()
        dragCounterRef.current += 1
        if (e.dataTransfer.types.includes('Files')) setIsDraggingFile(true)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => {
        e.preventDefault()
        dragCounterRef.current = Math.max(0, dragCounterRef.current - 1)
        if (dragCounterRef.current === 0) setIsDraggingFile(false)
      }}
      onDrop={(e) => void handleDropFiles(e)}
    >
      {isDraggingFile && (
        <div className="ae-view-enter absolute inset-4 z-30 rounded-2xl border border-dashed border-[#225d4e] dark:border-emerald-400 bg-white/92 dark:bg-[#17181B]/95 backdrop-blur-sm flex flex-col items-center justify-center text-[#225d4e] dark:text-emerald-300 pointer-events-none">
          <span className="absolute top-3 left-3 w-3 h-3 border-t-2 border-l-2 border-[#225d4e]/55 dark:border-emerald-400/55 rounded-tl-sm" />
          <span className="absolute top-3 right-3 w-3 h-3 border-t-2 border-r-2 border-[#225d4e]/55 dark:border-emerald-400/55 rounded-tr-sm" />
          <span className="absolute bottom-3 left-3 w-3 h-3 border-b-2 border-l-2 border-[#225d4e]/55 dark:border-emerald-400/55 rounded-bl-sm" />
          <span className="absolute bottom-3 right-3 w-3 h-3 border-b-2 border-r-2 border-[#225d4e]/55 dark:border-emerald-400/55 rounded-br-sm" />
          <FileUp className="w-6 h-6 mb-2" />
          <div className="text-[13.5px] font-medium">松开导入 Brief 文件</div>
          <div className="mt-1 text-[11.5px] text-zinc-500 dark:text-zinc-400">PDF · Word · PPT · Excel · 截图</div>
        </div>
      )}

      {!decoded ? (
        /* ==================== UNDECODED: Single Quiet Centered Intake ==================== */
        <div className="relative flex-1 min-h-0 overflow-y-auto px-6 flex flex-col items-center justify-center">
          <div className="absolute inset-0 ae-atelier-grid pointer-events-none" />
          <div className="relative z-10 w-full max-w-[660px] py-10 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                <span className="font-medium text-zinc-800 dark:text-zinc-100">
                  {preset.shortLabel}
                </span>
                <span>· {project.city}</span>
                <span>· {project.venueAreaSqm}㎡</span>
                <span>· {formatBudgetDisplay(project.budgetMin, project.budgetMax)}</span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDrawerMode('params')}
                  className="ae-press h-7 px-2 rounded-md text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  参数
                </button>
                <OverflowMenu
                  label="更多操作"
                  items={[
                    {
                      id: 'risks',
                      label: `${preset.shortLabel}前置排雷 (${preset.criticalRisks.length})`,
                      icon: <AlertTriangle className="w-3.5 h-3.5" />,
                      onSelect: () => setDrawerMode('risks')
                    }
                  ]}
                />
              </div>
            </div>

            {/* Unified Hairline Intake Surface */}
            <div className="ae-composer rounded-2xl border border-black/[0.1] dark:border-white/[0.11] bg-white dark:bg-[#17181B] focus-within:border-[#225d4e] dark:focus-within:border-emerald-500/75 overflow-hidden">
              <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                  拖入 PDF / Word / PPT / 截图，或在下方粘贴 Brief 文本
                </span>
                <button
                  type="button"
                  onClick={() => void handleImportFile()}
                  className="ae-press ae-btn-secondary h-7 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#1C1E24] text-[12px] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/50 inline-flex items-center gap-1.5"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  选择文件
                </button>
              </div>

              {project.brief.attachments.length > 0 && (
                <div className="px-4 pt-3 flex flex-wrap gap-1.5">
                  {project.brief.attachments.map((att) => (
                    <span
                      key={att.id}
                      className="ae-chip-in inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12px] text-zinc-700 dark:text-zinc-200"
                    >
                      <span className="text-[10px] font-mono uppercase text-[#225d4e] dark:text-emerald-300">
                        {att.ext || 'FILE'}
                      </span>
                      <span className="max-w-[240px] truncate">{att.name}</span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveAttachment(att.id, att.name)}
                        className="ae-press text-zinc-500 dark:text-zinc-400 hover:text-rose-500"
                        aria-label="移除附件"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <textarea
                rows={hasCustomRawText ? 8 : 5}
                value={rawDraft}
                onChange={(e) => setRawDraft(e.target.value)}
                onBlur={() => void commitBriefText()}
                placeholder="粘贴客户需求、微信聊天纪要或关键口径…"
                className="w-full p-4 bg-transparent text-[13.5px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 leading-relaxed outline-none resize-none selectable"
              />
            </div>

            {isThisProjectRunning && (
              <LiveStatusBar
                text={latestLiveStatus?.text || '正在拆解 Brief 与缺口…'}
                onExpand={() => setTaskProgressMinimized(false)}
                onCancel={() => void cancelActiveRun()}
              />
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleDecode()}
                disabled={isAgentRunning || !canDecode}
                className="ae-btn-primary h-9 px-4 rounded-lg disabled:opacity-40 text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isThisProjectRunning ? '正在拆解…' : '智能拆解 Brief'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== DECODED: Fixed Sub-toolbar (1 Primary CTA) + Local Scroll ==================== */
        <>
          <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/85 dark:bg-[#141518] backdrop-blur-sm flex items-center justify-between gap-3">
            <SegmentedControl
              ariaLabel="Brief 阶段视图"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                {
                  value: 'alignment',
                  label: '对齐追问',
                  count: `${handledCount}/${questions.length}`
                },
                {
                  value: 'decoded',
                  label: '需求要点',
                  count: decoded.missingGaps.length > 0 ? decoded.missingGaps.length : undefined,
                  countTone: 'danger'
                },
                {
                  value: 'source',
                  label: '原始 Brief',
                  count: project.brief.attachments.length > 0 ? project.brief.attachments.length : undefined
                }
              ]}
            />

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setDrawerMode('params')}
                className="ae-press h-7 px-2 rounded-md text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5 tabular-nums"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {project.city} · {project.venueAreaSqm}㎡ ·{' '}
                  {formatBudgetDisplay(project.budgetMin, project.budgetMax)}
                </span>
                <span className="md:hidden">参数</span>
              </button>

              <OverflowMenu
                label="Brief 更多操作"
                items={[
                  {
                    id: 'import',
                    label: '导入 Brief 文件',
                    icon: <FileUp className="w-3.5 h-3.5" />,
                    onSelect: () => void handleImportFile()
                  },
                  {
                    id: 'redecode',
                    label: '重新拆解 Brief',
                    icon: <RefreshCw className="w-3.5 h-3.5" />,
                    disabled: isAgentRunning || !canDecode,
                    onSelect: () => void handleDecode()
                  },
                  {
                    id: 'lock-only',
                    label: '仅锁定对齐并进入策略',
                    icon: <ArrowRight className="w-3.5 h-3.5" />,
                    onSelect: () => void handleLockAndGenerate(false)
                  },
                  {
                    id: 'risks',
                    label: `${preset.shortLabel}前置排雷`,
                    icon: <AlertTriangle className="w-3.5 h-3.5" />,
                    dividerBefore: true,
                    onSelect: () => setDrawerMode('risks')
                  }
                ]}
              />

              <button
                type="button"
                disabled={isAgentRunning}
                onClick={() => void handleLockAndGenerate(true)}
                className="ae-btn-primary h-7 px-3 rounded-lg disabled:opacity-45 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>锁定并生成策略</span>
              </button>
            </div>
          </div>

          {isThisProjectRunning && (
            <div className="shrink-0 px-6 py-2 border-b border-black/[0.06] dark:border-white/[0.07] bg-white/70 dark:bg-[#17181B]">
              <LiveStatusBar
                text={latestLiveStatus?.text || '正在处理中…'}
                onExpand={() => setTaskProgressMinimized(false)}
                onCancel={() => void cancelActiveRun()}
              />
            </div>
          )}

          {/* Local Scroll Body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 selectable">
            <div className="max-w-[960px] mx-auto space-y-6">
              {/* Hairline Core Summary Strip (Zero Card Shadow) */}
              <div className="pb-4 border-b border-black/[0.07] dark:border-white/[0.08] space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                  <span>核心命题</span>
                  {pendingCount > 0 && !project.brief.isAligned && (
                    <span className="text-amber-600 dark:text-amber-400 tabular-nums">
                      剩余 {pendingCount} 项待对齐
                    </span>
                  )}
                </div>
                <p className="text-[14.5px] font-medium text-zinc-900 dark:text-zinc-100 leading-relaxed">
                  {decoded.summary}
                </p>
              </div>

              <div key={activeTab} className="ae-view-enter">
              {activeTab === 'alignment' && (
                <div className="space-y-5">
                  <AlignmentCardDeck
                    questions={questions}
                    focusQuestionId={focusQuestionId}
                    onConsumeFocusQuestion={() => setFocusQuestionId(null)}
                    onUpdateQuestion={updateQuestion}
                    onAddQuestion={() => handleAddCustomQuestion()}
                    onRemoveQuestion={handleRemoveQuestion}
                  />

                  {/* Smooth Collapsible Hairline Private Notes */}
                  <div className="pt-3 border-t border-black/[0.07] dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setShowPrivateNotes((v) => !v)}
                      className="ae-press w-full flex items-center justify-between text-[12.5px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Lock className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                        <span>AE 私下补充上下文</span>
                        {privateDraft.trim() && !showPrivateNotes && (
                          <span className="text-[11px] text-[#225d4e] dark:text-emerald-300">
                            已填写
                          </span>
                        )}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          showPrivateNotes ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div className="ae-collapse" data-open={showPrivateNotes ? 'true' : 'false'}>
                      <div>
                        <textarea
                          rows={3}
                          value={privateDraft}
                          onChange={(e) => setPrivateDraft(e.target.value)}
                          onBlur={() => void commitBriefText()}
                          placeholder="甲方口头底价、老板偏爱风格、不想撞车的竞品玩法…"
                          className="mt-2.5 w-full px-3 py-2 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] text-[12.5px] text-zinc-800 dark:text-zinc-100 outline-none focus:border-[#225d4e] leading-relaxed"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'decoded' && (
                <div className="space-y-6">
                  {(decoded.audienceProfile || decoded.coreSellingPoints.length > 0) && (
                    <div className="pb-5 border-b border-black/[0.07] dark:border-white/[0.08] grid grid-cols-1 md:grid-cols-2 gap-5 text-[13px]">
                      {decoded.audienceProfile && (
                        <div className="space-y-1">
                          <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">核心受众</div>
                          <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed">
                            {decoded.audienceProfile}
                          </p>
                        </div>
                      )}
                      {decoded.coreSellingPoints.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">核心卖点</div>
                          <div className="flex flex-wrap gap-1.5">
                            {decoded.coreSellingPoints.map((sp, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-[12px] text-zinc-700 dark:text-zinc-200"
                              >
                                {sp}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Flat Hairline 2-Col Editorial Grid (Zero Card Boxes) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
                    <HairlineListSection title="商业目标" items={decoded.businessGoals} />
                    <HairlineListSection title="量化 KPI" items={decoded.kpis} />
                    <HairlineListSection title="必选项" items={decoded.mandatories} />
                    <HairlineListSection title="约束与红线" items={decoded.constraints} tone="warn" />
                    <HairlineListSection title="隐含诉求" items={decoded.implicitNeeds} tone="accent" />
                    <HairlineListSection
                      title="信息缺口雷达"
                      items={decoded.missingGaps}
                      tone="danger"
                      actionLabel="转为追问"
                      onItemAction={handleConvertGapToQuestion}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'source' && (
                <div className="space-y-6">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12.5px] font-medium text-zinc-700 dark:text-zinc-200">
                        已归档附件
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleImportFile()}
                        className="h-7 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] text-[12px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 inline-flex items-center gap-1"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        导入文件
                      </button>
                    </div>
                    {project.brief.attachments.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {project.brief.attachments.map((att) => (
                          <span
                            key={att.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#17181B] text-[12px]"
                          >
                            <span className="text-[10px] font-mono uppercase text-[#225d4e] dark:text-emerald-300">
                              {att.ext || 'DOC'}
                            </span>
                            <span className="max-w-[260px] truncate">{att.name}</span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveAttachment(att.id, att.name)}
                              className="text-zinc-500 dark:text-zinc-400 hover:text-rose-500"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[12px] text-zinc-500 dark:text-zinc-400">暂无附件，可直接拖入窗口导入</p>
                    )}
                  </div>

                  <div className="space-y-2 pt-4 border-t border-black/[0.07] dark:border-white/[0.08]">
                    <div className="flex items-center justify-between">
                      <span className="text-[12.5px] font-medium text-zinc-700 dark:text-zinc-200">
                        原始文本
                      </span>
                      <button
                        type="button"
                        disabled={isAgentRunning || !canDecode}
                        onClick={() => void handleDecode()}
                        className="text-[12px] text-[#225d4e] dark:text-emerald-300 hover:underline disabled:opacity-40"
                      >
                        保存并重新拆解
                      </button>
                    </div>
                    <textarea
                      rows={10}
                      value={rawDraft}
                      onChange={(e) => setRawDraft(e.target.value)}
                      onBlur={() => void commitBriefText()}
                      className="w-full rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] p-4 text-[13px] leading-relaxed outline-none focus:border-[#225d4e] selectable"
                    />
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Progressive Disclosure: Shared Parameters Drawer & Domain Risks Drawer */}
      <ProjectParamsDrawer
        open={drawerMode === 'params'}
        project={project}
        onClose={() => setDrawerMode(null)}
      />

      <SlideOverDrawer
        open={drawerMode === 'risks'}
        title={`${preset.shortLabel} · 前置排雷`}
        widthClass="w-[420px]"
        onClose={() => setDrawerMode(null)}
      >
        <ul className="space-y-3 text-[13px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
          {preset.criticalRisks.map((risk) => (
            <li
              key={risk}
              className="flex items-start gap-2.5 pb-3 border-b border-black/[0.06] dark:border-white/[0.07] last:border-0"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{risk}</span>
            </li>
          ))}
        </ul>
      </SlideOverDrawer>
    </div>
  )
}

const LiveStatusBar: React.FC<{
  text: string
  onExpand?: () => void
  onCancel: () => void
}> = ({ text, onExpand, onCancel }) => (
  <div className="flex items-center justify-between gap-3 text-[12px] text-zinc-600 dark:text-zinc-300">
    <div className="flex items-center gap-2 min-w-0">
      <span className="relative flex w-3 h-3 items-center justify-center shrink-0">
        <span className="absolute inset-0 rounded-full bg-[#225d4e]/50 dark:bg-emerald-400/50 ae-pulse-ring" />
        <span className="w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400" />
      </span>
      <span className="truncate">{text}</span>
    </div>
    <div className="flex items-center gap-2.5 shrink-0">
      {onExpand && (
        <button
          type="button"
          onClick={onExpand}
          className="ae-press inline-flex items-center gap-1 text-[11.5px] text-[#225d4e] dark:text-emerald-300 hover:underline"
        >
          <Maximize2 className="w-3 h-3" />
          展开进度
        </button>
      )}
      <button
        type="button"
        onClick={onCancel}
        className="ae-press inline-flex items-center gap-1 text-[11.5px] text-zinc-500 dark:text-zinc-400 hover:text-rose-500"
      >
        <Square className="w-2.5 h-2.5 fill-current" />
        中止
      </button>
    </div>
  </div>
)

const HairlineListSection: React.FC<{
  title: string
  items: string[]
  tone?: 'default' | 'accent' | 'warn' | 'danger'
  actionLabel?: string
  onItemAction?: (item: string) => void
}> = ({ title, items, tone = 'default', actionLabel, onItemAction }) => {
  const dotClass =
    tone === 'accent'
      ? 'bg-[#225d4e] dark:bg-emerald-400'
      : tone === 'warn'
        ? 'bg-amber-500'
        : tone === 'danger'
          ? 'bg-rose-500'
          : 'bg-zinc-300 dark:bg-zinc-600'

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between pb-1.5 border-b border-black/[0.07] dark:border-white/[0.08]">
        <h3 className="text-[12.5px] font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
        <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-[12px] text-zinc-500 dark:text-zinc-400">暂无</p>
      ) : (
        <ul className="space-y-2 text-[13px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${dotClass}`} />
              <div className="flex-1 min-w-0 space-y-1">
                <div>{renderFormattedBullet(item)}</div>
                {actionLabel && onItemAction && (
                  <button
                    type="button"
                    onClick={() => onItemAction(item)}
                    className="ae-press inline-flex items-center gap-0.5 text-[11.5px] text-[#225d4e] dark:text-emerald-300 hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    {actionLabel}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
