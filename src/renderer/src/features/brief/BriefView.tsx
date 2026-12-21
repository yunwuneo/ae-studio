import React, { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  FileUp,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Target,
  TrendingUp,
  Users,
  X
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { AlignmentQuestion, EventType, Project } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { AlignmentCardDeck } from './AlignmentCardDeck'

interface BriefViewProps {
  project: Project
}

type BriefTab = 'alignment' | 'decoded' | 'source'
type DecodedFilter = 'all' | 'goals' | 'rules' | 'insights'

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
    setActiveStage,
    notify
  } = useWorkspaceStore()

  const [rawDraft, setRawDraft] = useState(project.brief.rawText)
  const [privateDraft, setPrivateDraft] = useState(project.brief.privateNotes)
  const [activeTab, setActiveTab] = useState<BriefTab>('alignment')
  const [focusQuestionId, setFocusQuestionId] = useState<string | null>(null)
  const [showMetaEditor, setShowMetaEditor] = useState(false)
  const [decodedFilter, setDecodedFilter] = useState<DecodedFilter>('all')
  const [showPrivateNotes, setShowPrivateNotes] = useState(
    Boolean(project.brief.privateNotes.trim())
  )
  const [showEmptyRisks, setShowEmptyRisks] = useState(false)
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  const dragCounterRef = useRef(0)

  useEffect(() => {
    setRawDraft(project.brief.rawText)
    setPrivateDraft(project.brief.privateNotes)
  }, [project.id, project.brief.rawText, project.brief.privateNotes])

  useEffect(() => {
    setActiveTab('alignment')
    setShowMetaEditor(false)
    setDecodedFilter('all')
    setShowPrivateNotes(Boolean(project.brief.privateNotes.trim()))
  }, [project.id])

  const preset = EVENT_DOMAIN_PRESETS[project.eventType]
  const decoded = project.brief.decoded
  const questions = project.brief.alignmentQuestions
  const answeredCount = questions.filter((q) => q.status === 'answered').length
  const askClientCount = questions.filter((q) => q.status === 'ask_client').length
  const handledCount = answeredCount + askClientCount
  const pendingCount = questions.length - handledCount

  const isThisProjectRunning = Boolean(
    isAgentRunning && (!activeRunMeta || activeRunMeta.projectId === project.id)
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
    notify(res.parseNote || `已导入 Brief 附件「${res.fileName}」并归档至项目本地目录`, 'success')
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

  const handleDragEnter = (e: React.DragEvent): void => {
    e.preventDefault()
    dragCounterRef.current += 1
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingFile(true)
    }
  }

  const handleDragOver = (e: React.DragEvent): void => {
    e.preventDefault()
  }

  const handleDragLeave = (e: React.DragEvent): void => {
    e.preventDefault()
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1)
    if (dragCounterRef.current === 0) {
      setIsDraggingFile(false)
    }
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
    setShowMetaEditor(false)
    await runAgentTask({ projectId: project.id, capability: 'brief_decode' })
  }

  const handleAddCustomQuestion = (prefillQuestion?: string): string => {
    const id = `aq-custom-${Date.now()}`
    const fresh: AlignmentQuestion = {
      id,
      category: prefillQuestion ? '信息缺口跟进' : 'AE 补充确认',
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
    notify('已将该缺口加入人机对齐清单', 'success')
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
    const nextQuestions = latest.brief.alignmentQuestions.map((q) =>
      q.id === qId ? updater(q) : q
    )
    void updateProject({
      ...latest,
      brief: {
        ...latest.brief,
        alignmentQuestions: nextQuestions
      }
    })
  }

  const handleLockAndGenerate = async (autoGenerateStrategy: boolean): Promise<void> => {
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project
    await updateProject({
      ...latest,
      brief: {
        ...latest.brief,
        rawText: rawDraft,
        privateNotes: privateDraft,
        isAligned: true,
        alignedAt: new Date().toISOString()
      }
    })
    if (autoGenerateStrategy) {
      await runAgentTask({ projectId: project.id, capability: 'strategy_research' })
    } else {
      setActiveStage('strategy')
    }
  }

  const hasCustomRawText = !isAutoAttachmentPlaceholder(rawDraft)

  return (
    <div
      className="h-full flex flex-col overflow-hidden relative bg-[#F7F7F5] dark:bg-[#141518]"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDropFiles(e)}
    >
      {/* Full-canvas Drag-and-Drop Overlay */}
      {isDraggingFile && (
        <div className="absolute inset-4 z-30 rounded-2xl border-2 border-dashed border-[#225d4e] bg-white/90 dark:bg-[#181A1F]/92 backdrop-blur-sm flex flex-col items-center justify-center text-[#225d4e] dark:text-emerald-300 pointer-events-none shadow-lg">
          <div className="w-12 h-12 rounded-2xl bg-[#225d4e]/10 flex items-center justify-center mb-3">
            <FileUp className="w-6 h-6" />
          </div>
          <div className="text-[15px] font-semibold">松开即可导入并解析 Brief 文件</div>
          <div className="text-[12px] opacity-75 mt-1">
            支持 .pdf / .docx / .pptx / .xlsx / .txt / .md 与截图
          </div>
        </div>
      )}

      {!decoded ? (
        /* ==================== STATE A: UNDECODED (File-First Focused Stage) ==================== */
        <div className="flex-1 overflow-y-auto px-6 py-8">
          <div className="max-w-2xl mx-auto space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[19px] font-semibold text-zinc-900 dark:text-zinc-100">
                  导入客户 Brief，开始智能拆解
                </h2>
                <button
                  type="button"
                  onClick={() => setShowMetaEditor(!showMetaEditor)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1E2026] text-[12px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  基础参数
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                <span className="px-2 py-0.5 rounded-md bg-[#225d4e]/10 text-[#225d4e] dark:text-emerald-300 font-medium text-[11.5px]">
                  {preset.shortLabel}
                </span>
                <span>{project.city}</span>
                <span>· {project.venueAreaSqm}㎡</span>
                <span className="tabular-nums">
                  · ¥{(project.budgetMin / 10000).toFixed(0)}-{(project.budgetMax / 10000).toFixed(0)}万
                </span>
                {project.targetDate && <span className="tabular-nums">· {project.targetDate}</span>}
              </div>
            </div>

            {showMetaEditor && (
              <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-4">
                <MetadataEditor project={project} onChange={(next) => void updateProject(next)} />
              </div>
            )}

            {/* File-First Dropzone */}
            <div className="rounded-2xl border border-dashed border-black/[0.16] dark:border-white/[0.18] bg-white dark:bg-[#1A1C21] p-6 transition-colors hover:border-[#225d4e]/60">
              <div className="flex flex-col items-center text-center">
                <div className="w-10 h-10 rounded-xl bg-[#225d4e]/[0.08] dark:bg-emerald-500/12 text-[#225d4e] dark:text-emerald-300 flex items-center justify-center mb-2.5">
                  <FileUp className="w-5 h-5" />
                </div>
                <div className="text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100">
                  拖入 Brief 文件到此处，或点击上传
                </div>
                <p className="text-[11.5px] text-zinc-400 mt-1 mb-3.5">
                  支持 PDF（含扫描件）、Word、PPT、Excel、Markdown 与截图
                </p>
                <button
                  type="button"
                  onClick={() => void handleImportFile()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-black/[0.12] dark:border-white/[0.14] bg-zinc-50 dark:bg-white/[0.06] hover:border-[#225d4e] hover:text-[#225d4e] dark:hover:text-emerald-300 text-[12px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  选择本地文件
                </button>
              </div>

              {project.brief.attachments.length > 0 && (
                <div className="mt-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-wrap gap-2">
                  {project.brief.attachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#225d4e]/[0.07] dark:bg-emerald-500/12 border border-[#225d4e]/20 text-[12px] text-zinc-800 dark:text-zinc-100"
                    >
                      <span className="px-1 py-px rounded bg-[#225d4e] text-white text-[9.5px] font-mono uppercase">
                        {att.ext || 'FILE'}
                      </span>
                      <span className="max-w-[280px] truncate">{att.name}</span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveAttachment(att.id, att.name)}
                        className="text-zinc-400 hover:text-rose-500 ml-0.5"
                        title="移除附件"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Supplemental Raw Text Area */}
            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-medium text-zinc-700 dark:text-zinc-200">
                  {project.brief.attachments.length > 0
                    ? '补充文字说明 / 微信记录（可选）'
                    : '或直接粘贴微信记录、邮件需求与会议纪要'}
                </label>
                {rawDraft.trim() && (
                  <span className="text-[11px] text-zinc-400 tabular-nums">
                    {rawDraft.trim().length} 字
                  </span>
                )}
              </div>
              <textarea
                rows={hasCustomRawText ? 7 : 3}
                value={rawDraft}
                onChange={(e) => setRawDraft(e.target.value)}
                onBlur={() => void commitBriefText()}
                placeholder="粘贴客户口头需求、邮件摘要、关键补充口径…"
                className="w-full rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-zinc-50/60 dark:bg-[#141518] focus:bg-white dark:focus:bg-[#141518] p-3 text-[12.5px] text-zinc-800 dark:text-zinc-100 leading-relaxed outline-none focus:border-[#225d4e] resize-y selectable transition-colors"
              />
            </div>

            {/* Collapsible AE Pre-check Tips */}
            <div className="rounded-xl border border-amber-500/20 bg-amber-50/60 dark:bg-amber-950/20 px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => setShowEmptyRisks(!showEmptyRisks)}
                className="w-full flex items-center justify-between text-[12px] font-medium text-amber-800 dark:text-amber-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {preset.shortLabel} · AE 前置排雷提醒（{preset.criticalRisks.length} 条）
                </span>
                {showEmptyRisks ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {showEmptyRisks && (
                <ul className="mt-2 pt-2 border-t border-amber-500/15 text-[12px] text-amber-900/80 dark:text-amber-200/80 space-y-1 list-disc pl-4">
                  {preset.criticalRisks.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </div>

            {isThisProjectRunning && (
              <LiveStatusBanner
                text={latestLiveStatus?.text || '正在拆解 Brief 与缺口…'}
                onCancel={() => void cancelActiveRun()}
              />
            )}

            <button
              type="button"
              onClick={() => void handleDecode()}
              disabled={isAgentRunning || !canDecode}
              className="w-full py-2.5 rounded-xl bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-40 text-white text-[13.5px] font-medium flex items-center justify-center gap-2 shadow-xs transition-colors"
            >
              {isThisProjectRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Agent 正在拆解 Brief 与生成对齐追问…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  AI 智能拆解 Brief & 生成对齐追问
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* ==================== STATE B: DECODED (Task-First, Zero Double Toolbar) ==================== */
        <>
          <div className="flex-1 overflow-y-auto px-6 py-5 selectable">
            <div className="max-w-[1060px] mx-auto space-y-5">
              {isThisProjectRunning && (
                <LiveStatusBanner
                  text={latestLiveStatus?.text || 'Agent 正在处理中…'}
                  onCancel={() => void cancelActiveRun()}
                />
              )}

              {/* 1. Unified Brief Hero Summary Card (replaces cramped top bar + duplicate banners) */}
              <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] shadow-[0_1px_6px_rgba(0,0,0,0.025)] px-5 py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#225d4e] dark:text-emerald-300">
                      核心命题
                    </span>
                    <span className="h-3.5 w-px bg-black/[0.08] dark:bg-white/[0.1]" />
                    <button
                      type="button"
                      onClick={() => setShowMetaEditor((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11.5px] border transition-colors ${
                        showMetaEditor
                          ? 'border-[#225d4e] bg-[#225d4e]/8 text-[#225d4e] dark:text-emerald-300 font-medium'
                          : 'border-black/[0.07] dark:border-white/[0.09] bg-zinc-50 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50'
                      }`}
                    >
                      <span>{project.city}</span>
                      <span className="opacity-40">·</span>
                      <span className="tabular-nums">{project.venueAreaSqm}㎡</span>
                      <span className="opacity-40">·</span>
                      <span className="tabular-nums">
                        ¥{(project.budgetMin / 10000).toFixed(0)}-{(project.budgetMax / 10000).toFixed(0)}万
                      </span>
                      {project.targetDate && (
                        <>
                          <span className="opacity-40 hidden sm:inline">·</span>
                          <span className="tabular-nums hidden sm:inline">{project.targetDate}</span>
                        </>
                      )}
                      <SlidersHorizontal className="w-3 h-3 ml-0.5 opacity-60" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleImportFile()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#202228] hover:border-[#225d4e]/50 text-[12px] text-zinc-600 dark:text-zinc-300 transition-colors"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      导入文件
                    </button>
                    <button
                      type="button"
                      disabled={isAgentRunning || !canDecode}
                      onClick={() => void handleDecode()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#202228] hover:border-[#225d4e]/50 disabled:opacity-45 text-[12px] text-zinc-600 dark:text-zinc-300 transition-colors"
                    >
                      {isThisProjectRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      重新拆解
                    </button>
                  </div>
                </div>

                <p className="text-[15px] font-medium text-zinc-900 dark:text-zinc-50 leading-[1.7]">
                  {decoded.summary}
                </p>

                {showMetaEditor && (
                  <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <MetadataEditor
                      project={project}
                      onChange={(next) => void updateProject(next)}
                    />
                  </div>
                )}
              </div>

              {/* 2. Clear Task-First Tab Switcher (Puts Interactive Alignment Immediately Above The Fold!) */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center p-0.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.04] dark:border-white/[0.05]">
                  <button
                    type="button"
                    onClick={() => setActiveTab('alignment')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] transition-all ${
                      activeTab === 'alignment'
                        ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-semibold shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400" />
                    <span>人机对齐</span>
                    <span
                      className={`px-1.5 py-px rounded-full text-[10.5px] font-mono tabular-nums ${
                        pendingCount > 0
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {handledCount}/{questions.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('decoded')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] transition-all ${
                      activeTab === 'decoded'
                        ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-semibold shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Target className="w-3.5 h-3.5" />
                    <span>拆解要点</span>
                    {decoded.missingGaps.length > 0 && (
                      <span className="px-1.5 py-px rounded-full text-[10.5px] bg-rose-500/12 text-rose-600 dark:text-rose-300 font-mono tabular-nums">
                        {decoded.missingGaps.length} 缺口
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('source')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] transition-all ${
                      activeTab === 'source'
                        ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-semibold shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>原文与排雷</span>
                    {project.brief.attachments.length > 0 && (
                      <span className="text-[11px] font-mono opacity-65">
                        {project.brief.attachments.length}
                      </span>
                    )}
                  </button>
                </div>

                {activeTab === 'decoded' && (
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.07] text-[11.5px]">
                    {(
                      [
                        { key: 'all', label: '全部维度' },
                        { key: 'goals', label: '目标与 KPI' },
                        { key: 'rules', label: '必选与红线' },
                        { key: 'insights', label: '洞察与缺口' }
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setDecodedFilter(tab.key)}
                        className={`px-2.5 py-1 rounded-md transition-all whitespace-nowrap ${
                          decodedFilter === tab.key
                            ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-medium shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Active Tab Content */}
              {activeTab === 'alignment' && (
                <div className="space-y-4">
                  <AlignmentCardDeck
                    questions={questions}
                    focusQuestionId={focusQuestionId}
                    onConsumeFocusQuestion={() => setFocusQuestionId(null)}
                    onUpdateQuestion={updateQuestion}
                    onAddQuestion={() => handleAddCustomQuestion()}
                    onRemoveQuestion={handleRemoveQuestion}
                  />

                  {/* Compact Collapsible AE Private Notes */}
                  <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setShowPrivateNotes(!showPrivateNotes)}
                      className="w-full flex items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-zinc-700 dark:text-zinc-200">
                        <Lock className="w-3.5 h-3.5 text-zinc-400" />
                        AE 私下掌握的额外上下文
                        <span className="text-[11px] font-normal text-zinc-400">
                          （仅喂给策略 Agent，不对外展示）
                        </span>
                      </span>
                      <span className="text-[11.5px] text-zinc-400 inline-flex items-center gap-1 shrink-0">
                        {privateDraft.trim() && !showPrivateNotes && (
                          <span className="text-[#225d4e] dark:text-emerald-400 font-medium">
                            已填写
                          </span>
                        )}
                        {showPrivateNotes ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>
                    {showPrivateNotes && (
                      <textarea
                        rows={3}
                        value={privateDraft}
                        onChange={(e) => setPrivateDraft(e.target.value)}
                        onBlur={() => void commitBriefText()}
                        placeholder="例如：甲方老板偏爱的案例风格、真实可谈判的预算底线、不想撞车的竞品活动…"
                        className="mt-2.5 w-full px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/70 dark:bg-[#141518] focus:bg-white dark:focus:bg-[#141518] text-[12.5px] text-zinc-800 dark:text-zinc-100 outline-none focus:border-[#225d4e] leading-relaxed transition-colors"
                      />
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'decoded' && (
                <div className="space-y-4">
                  {/* Audience & Core Selling Points Strip */}
                  {(decoded.audienceProfile || decoded.coreSellingPoints.length > 0) && (
                    <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-4 grid grid-cols-1 md:grid-cols-12 gap-4 text-[12.5px]">
                      {decoded.audienceProfile && (
                        <div className="md:col-span-6 flex items-start gap-2 text-zinc-600 dark:text-zinc-300">
                          <Users className="w-4 h-4 mt-0.5 shrink-0 text-[#225d4e] dark:text-emerald-400" />
                          <span className="leading-relaxed">
                            <strong className="font-semibold text-zinc-800 dark:text-zinc-100 mr-1">
                              核心受众：
                            </strong>
                            {decoded.audienceProfile}
                          </span>
                        </div>
                      )}
                      {decoded.coreSellingPoints.length > 0 && (
                        <div
                          className={`${
                            decoded.audienceProfile ? 'md:col-span-6' : 'md:col-span-12'
                          } flex flex-wrap items-center gap-1.5`}
                        >
                          <span className="text-[12px] font-semibold text-zinc-700 dark:text-zinc-200 mr-1">
                            核心卖点：
                          </span>
                          {decoded.coreSellingPoints.map((sp, i) => (
                            <span
                              key={i}
                              className="px-2.5 py-0.5 rounded-md bg-[#225d4e]/[0.08] dark:bg-emerald-500/12 text-[#225d4e] dark:text-emerald-300 text-[12px]"
                            >
                              {sp}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Clean 2-col InfoCards */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {(decodedFilter === 'all' || decodedFilter === 'goals') && (
                      <>
                        <InfoCard
                          title="商业目标"
                          icon={<Target className="w-4 h-4" />}
                          items={decoded.businessGoals}
                        />
                        <InfoCard
                          title="核心量化 KPI"
                          icon={<TrendingUp className="w-4 h-4" />}
                          items={decoded.kpis}
                        />
                      </>
                    )}
                    {(decodedFilter === 'all' || decodedFilter === 'rules') && (
                      <>
                        <InfoCard
                          title="明确必选项（Mandatories）"
                          icon={<ListChecks className="w-4 h-4" />}
                          items={decoded.mandatories}
                        />
                        <InfoCard
                          title="约束与红线"
                          icon={<ShieldAlert className="w-4 h-4" />}
                          items={decoded.constraints}
                          tone="warn"
                        />
                      </>
                    )}
                    {(decodedFilter === 'all' || decodedFilter === 'insights') && (
                      <>
                        <InfoCard
                          title="AE 视角隐含诉求"
                          icon={<Lightbulb className="w-4 h-4" />}
                          items={decoded.implicitNeeds}
                          tone="accent"
                        />
                        <InfoCard
                          title="关键信息缺口雷达"
                          icon={<AlertCircle className="w-4 h-4" />}
                          items={decoded.missingGaps}
                          tone="danger"
                          actionLabel="转为对齐追问"
                          onItemAction={handleConvertGapToQuestion}
                        />
                      </>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'source' && (
                <div className="space-y-4">
                  {/* Attachments & Upload */}
                  <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                        已归档 Brief 文件（支持直接拖入窗口）
                      </h3>
                      <button
                        type="button"
                        onClick={() => void handleImportFile()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] hover:border-[#225d4e] text-[12px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        导入新文件
                      </button>
                    </div>
                    {project.brief.attachments.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {project.brief.attachments.map((att) => (
                          <span
                            key={att.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-white/[0.05] border border-black/[0.07] dark:border-white/[0.08] text-[12px] text-zinc-700 dark:text-zinc-200"
                          >
                            <span className="px-1.5 py-px rounded bg-[#225d4e]/15 text-[#225d4e] dark:text-emerald-300 text-[10px] font-mono font-semibold uppercase">
                              {att.ext || 'DOC'}
                            </span>
                            <span className="max-w-[260px] truncate">{att.name}</span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveAttachment(att.id, att.name)}
                              className="text-zinc-400 hover:text-rose-500"
                              title="移除附件"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[12.5px] text-zinc-400">
                        暂无附件，可直接将 PDF / Word / PPT / 截图拖进此页面。
                      </p>
                    )}
                  </div>

                  {/* Editable Raw Text */}
                  <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                        原始 Brief 文本与补充说明
                      </h3>
                      <button
                        type="button"
                        disabled={isAgentRunning || !canDecode}
                        onClick={() => void handleDecode()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12px] font-medium transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        保存并重新拆解
                      </button>
                    </div>
                    <textarea
                      rows={8}
                      value={rawDraft}
                      onChange={(e) => setRawDraft(e.target.value)}
                      onBlur={() => void commitBriefText()}
                      placeholder="粘贴微信记录、邮件需求或客户补充口径…"
                      className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50/70 dark:bg-[#141518] focus:bg-white dark:focus:bg-[#141518] p-3.5 text-[13px] text-zinc-800 dark:text-zinc-100 leading-relaxed outline-none focus:border-[#225d4e] resize-y selectable"
                    />
                  </div>

                  {/* Domain Critical Risks */}
                  <div className="rounded-2xl border border-amber-500/25 bg-amber-50/60 dark:bg-amber-950/20 p-5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-amber-900 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4" />
                      {preset.shortLabel} · AE 前置排雷清单
                    </div>
                    <ul className="text-[12.5px] text-amber-950/85 dark:text-amber-200/85 space-y-1.5 list-disc pl-5 leading-relaxed">
                      {preset.criticalRisks.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Clean Sticky Bottom CTA Bar */}
          <div className="shrink-0 px-6 py-3 border-t border-black/[0.07] dark:border-white/[0.08] bg-white/95 dark:bg-[#16171B] backdrop-blur-sm flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400 min-w-0">
              {project.brief.isAligned ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">需求基准已锁定，可随时进入或重新生成策略方案</span>
                </>
              ) : pendingCount === 0 && questions.length > 0 ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">
                    全部 {questions.length} 项对齐已处理
                    {askClientCount > 0 ? `（含 ${askClientCount} 项待问客户）` : ''}
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="truncate">
                    还有 {pendingCount} 项待对齐，建议确认后启动策略生成
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleLockAndGenerate(false)}
                className="px-3.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12.5px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] whitespace-nowrap transition-colors"
              >
                仅锁定对齐
              </button>
              <button
                type="button"
                disabled={isAgentRunning}
                onClick={() => void handleLockAndGenerate(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12.5px] font-medium shadow-xs whitespace-nowrap transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                锁定并生成策略创意
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const LiveStatusBanner: React.FC<{ text: string; onCancel: () => void }> = ({ text, onCancel }) => (
  <div className="rounded-xl border border-[#225d4e]/25 bg-[#225d4e]/[0.06] dark:bg-emerald-500/12 px-4 py-2.5 flex items-center justify-between gap-3">
    <div className="flex items-center gap-2.5 min-w-0">
      <Loader2 className="w-4 h-4 animate-spin text-[#225d4e] dark:text-emerald-300 shrink-0" />
      <span className="text-[12.5px] text-zinc-700 dark:text-zinc-100 truncate">{text}</span>
    </div>
    <button
      type="button"
      onClick={onCancel}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10 shrink-0 transition-colors"
    >
      <Square className="w-2.5 h-2.5 fill-current" />
      中止
    </button>
  </div>
)

const MetadataEditor: React.FC<{
  project: Project
  onChange: (next: Project) => void
}> = ({ project, onChange }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[12px]">
    <label className="space-y-1">
      <span className="text-[11px] text-zinc-400">活动类型</span>
      <select
        value={project.eventType}
        onChange={(e) => onChange({ ...project, eventType: e.target.value as EventType })}
        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
      >
        <option value="popup">快闪 Pop-up</option>
        <option value="roadshow">路演巡展</option>
        <option value="booth">小型展会</option>
      </select>
    </label>
    <label className="space-y-1">
      <span className="text-[11px] text-zinc-400">城市 / 商圈</span>
      <input
        value={project.city}
        onChange={(e) => onChange({ ...project, city: e.target.value })}
        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
      />
    </label>
    <label className="space-y-1">
      <span className="text-[11px] text-zinc-400">面积 (㎡)</span>
      <input
        type="number"
        value={project.venueAreaSqm}
        onChange={(e) => onChange({ ...project, venueAreaSqm: Number(e.target.value) || 0 })}
        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] tabular-nums"
      />
    </label>
    <label className="space-y-1">
      <span className="text-[11px] text-zinc-400">目标开展日</span>
      <input
        type="date"
        value={project.targetDate}
        onChange={(e) => onChange({ ...project, targetDate: e.target.value })}
        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] tabular-nums"
      />
    </label>
    <label className="space-y-1">
      <span className="text-[11px] text-zinc-400">预算下限 (¥)</span>
      <input
        type="number"
        step={10000}
        value={project.budgetMin}
        onChange={(e) => onChange({ ...project, budgetMin: Number(e.target.value) || 0 })}
        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] tabular-nums"
      />
    </label>
    <label className="space-y-1">
      <span className="text-[11px] text-zinc-400">预算上限 (¥)</span>
      <input
        type="number"
        step={10000}
        value={project.budgetMax}
        onChange={(e) => onChange({ ...project, budgetMax: Number(e.target.value) || 0 })}
        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] tabular-nums"
      />
    </label>
  </div>
)

const InfoCard: React.FC<{
  title: string
  icon: React.ReactNode
  items: string[]
  tone?: 'default' | 'accent' | 'warn' | 'danger'
  actionLabel?: string
  onItemAction?: (item: string) => void
}> = ({ title, icon, items, tone = 'default', actionLabel, onItemAction }) => {
  const toneStyles =
    tone === 'accent'
      ? {
          card: 'border-[#225d4e]/20 bg-[#225d4e]/[0.03] dark:bg-emerald-500/[0.06]',
          icon: 'text-[#225d4e] dark:text-emerald-400',
          dot: 'bg-[#225d4e]/60 dark:bg-emerald-400/70'
        }
      : tone === 'warn'
        ? {
            card: 'border-amber-500/25 bg-amber-50/45 dark:bg-amber-950/20',
            icon: 'text-amber-600 dark:text-amber-400',
            dot: 'bg-amber-500/70'
          }
        : tone === 'danger'
          ? {
              card: 'border-rose-500/25 bg-rose-50/45 dark:bg-rose-950/20',
              icon: 'text-rose-600 dark:text-rose-400',
              dot: 'bg-rose-500/70'
            }
          : {
              card: 'border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21]',
              icon: 'text-zinc-500 dark:text-zinc-400',
              dot: 'bg-zinc-300 dark:bg-zinc-600'
            }

  return (
    <div className={`rounded-2xl border p-5 shadow-[0_1px_2px_rgba(0,0,0,0.015)] ${toneStyles.card}`}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
          <span className={toneStyles.icon}>{icon}</span>
          <span>{title}</span>
        </div>
        <span className="text-[11px] tabular-nums text-zinc-400 px-1.5 py-px rounded bg-black/[0.04] dark:bg-white/[0.07]">
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-[12.5px] text-zinc-400">暂无记录</p>
      ) : (
        <ul className="space-y-2.5 text-[13px] text-zinc-600 dark:text-zinc-300 leading-[1.7]">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 group">
              <span className={`w-1.5 h-1.5 rounded-full mt-[10px] shrink-0 ${toneStyles.dot}`} />
              <div className="flex-1 min-w-0 space-y-1">
                <div>{renderFormattedBullet(item)}</div>
                {actionLabel && onItemAction && (
                  <button
                    type="button"
                    onClick={() => onItemAction(item)}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#225d4e] dark:text-emerald-300 hover:underline"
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
    </div>
  )
}
