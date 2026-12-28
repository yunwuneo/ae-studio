import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Download,
  FolderPlus,
  Loader2,
  MessageSquare,
  Plus,
  Sparkles,
  Square,
  Trash2
} from 'lucide-react'
import type {
  ClientCaseOwnership,
  ClientPastCase,
  ClientProfile,
  CreateProjectInput,
  LibraryItem
} from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { AddAssetModal, type CaptureTab } from '../library/AddAssetModal'
import { ClientAnalysisTab } from './ClientAnalysisTab'
import { ClientBrandTab } from './ClientBrandTab'
import { ClientCaseDrawer } from './ClientCaseDrawer'
import {
  CLIENT_BTN_PRIMARY,
  CLIENT_DIVIDER,
  COOPERATION_STATUS_META,
  createEmptyPastCase,
  formatShortTime
} from './clientConstants'
import { ClientPastCasesTab } from './ClientPastCasesTab'
import { ClientReferencesTab } from './ClientReferencesTab'
import { ClientStakeholdersTab } from './ClientStakeholdersTab'
import { useClientAutosave } from './useClientAutosave'

export type ClientDetailTab = 'brand' | 'stakeholders' | 'cases' | 'references' | 'analysis'

interface Props {
  client: ClientProfile
  onBack: () => void
  onSwitchClient: (clientId: string) => void
}

export const ClientDetailWorkspace: React.FC<Props> = ({
  client,
  onBack,
  onSwitchClient
}) => {
  const {
    clients,
    projects,
    libraryItems,
    isAgentRunning,
    activeRunMeta,
    deleteClient,
    analyzeClient,
    cancelActiveRun,
    exportClientMarkdown,
    openAgentWithClient,
    openNewProjectModal,
    notify
  } = useWorkspaceStore()

  const { draft, status, update, flush } = useClientAutosave(client)
  const [activeTab, setActiveTab] = useState<ClientDetailTab>('brand')
  const [focusInstruction, setFocusInstruction] = useState('')

  // Past Case SlideOver Drawer state
  const [editingCase, setEditingCase] = useState<ClientPastCase | null>(null)
  const [editingCaseIsNew, setEditingCaseIsNew] = useState(false)
  const [newlyLinkedAsset, setNewlyLinkedAsset] = useState<{ id: string; seq: number } | null>(null)

  // Add Asset Modal state (pre-linked to this client, optionally auto-attached to open case)
  const [assetCapture, setAssetCapture] = useState<{
    tab: CaptureTab
    initialUrl?: string
    attachToCase?: boolean
  } | null>(null)

  const clientProjects = useMemo(
    () => projects.filter((p) => p.clientId === draft.id),
    [projects, draft.id]
  )

  const clientAssets = useMemo(
    () => libraryItems.filter((item) => item.linkedClientIds.includes(draft.id)),
    [libraryItems, draft.id]
  )

  const isAnalyzingThis = Boolean(
    isAgentRunning && activeRunMeta?.source === 'client' && activeRunMeta.clientId === draft.id
  )

  // Keyboard ⌘S / Ctrl+S immediate save
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void flush(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [flush])

  const handleBack = async (): Promise<void> => {
    await flush(false)
    onBack()
  }

  const handleSwitchClient = async (nextId: string): Promise<void> => {
    if (nextId === draft.id) return
    await flush(false)
    setEditingCase(null)
    onSwitchClient(nextId)
  }

  const handleAddStakeholder = (): void => {
    update(
      (prev) => ({
        ...prev,
        stakeholders: [
          ...prev.stakeholders,
          {
            id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            name: '新决策人',
            role: '职务',
            decisionPower: 'key_influencer',
            contactInfo: '',
            aestheticPref: '',
            coreConcern: '',
            communicationStyle: '',
            taboos: ''
          }
        ]
      }),
      true
    )
  }

  const handleOpenNewCase = (ownership: ClientCaseOwnership = 'external'): void => {
    setEditingCaseIsNew(true)
    setEditingCase(createEmptyPastCase(ownership))
  }

  const handleEditCase = (entry: ClientPastCase): void => {
    setEditingCaseIsNew(false)
    setEditingCase(entry)
  }

  const handleArchiveProjectAsCase = (preset: ClientPastCase): void => {
    setEditingCaseIsNew(true)
    setEditingCase(preset)
  }

  const handleSaveCase = (entry: ClientPastCase): void => {
    update((prev) => {
      const exists = prev.pastCases.some((c) => c.id === entry.id)
      return {
        ...prev,
        pastCases: exists
          ? prev.pastCases.map((c) => (c.id === entry.id ? entry : c))
          : [entry, ...prev.pastCases]
      }
    }, true)
    setEditingCase(null)
    notify(editingCaseIsNew ? `已录入过往案例「${entry.title}」` : `已更新案例「${entry.title}」`, 'success')
  }

  const handleDeleteCase = (caseId: string): void => {
    update(
      (prev) => ({
        ...prev,
        pastCases: prev.pastCases.filter((c) => c.id !== caseId)
      }),
      true
    )
    if (editingCase?.id === caseId) setEditingCase(null)
    notify('已删除过往案例', 'info')
  }

  const handleRunAnalysis = async (): Promise<void> => {
    await flush(false)
    void analyzeClient(draft.id, focusInstruction)
  }

  const handleStartProject = (preset?: Partial<CreateProjectInput>): void => {
    openNewProjectModal({
      clientId: draft.id,
      city: draft.preferredCities[0] || '上海',
      venueType: draft.preferredVenues[0] || '商圈室内中庭',
      eventType: draft.preferredEventTypes[0] || 'popup',
      ...preset
    })
  }

  const handleAssetCreated = (item: LibraryItem): void => {
    if (assetCapture?.attachToCase && editingCase) {
      setNewlyLinkedAsset((prev) => ({ id: item.id, seq: (prev?.seq ?? 0) + 1 }))
    }
    setAssetCapture(null)
  }

  const statusMeta = COOPERATION_STATUS_META[draft.cooperationStatus]

  const tabs: Array<{ id: ClientDetailTab; label: string; count?: number; hasDot?: boolean }> = [
    { id: 'brand', label: '品牌档案' },
    {
      id: 'stakeholders',
      label: '决策与红线',
      count: draft.stakeholders.length + draft.redlines.length
    },
    { id: 'cases', label: '过往案例', count: draft.pastCases.length },
    {
      id: 'references',
      label: '参考与资产',
      count: clientAssets.length + draft.referenceLinks.length
    },
    { id: 'analysis', label: '全局分析', hasDot: Boolean(draft.brandAnalysis) }
  ]

  // Strictly ONE solid Primary CTA in the viewport depending on active tab
  const renderPrimaryCta = (): React.ReactNode => {
    if (activeTab === 'cases') {
      return (
        <button
          type="button"
          onClick={() => handleOpenNewCase('external')}
          className={`${CLIENT_BTN_PRIMARY} h-7 py-0 shrink-0`}
        >
          <Plus className="w-3.5 h-3.5" />
          录入案例
        </button>
      )
    }
    if (activeTab === 'stakeholders') {
      return (
        <button
          type="button"
          onClick={handleAddStakeholder}
          className={`${CLIENT_BTN_PRIMARY} h-7 py-0 shrink-0`}
        >
          <Plus className="w-3.5 h-3.5" />
          添加决策人
        </button>
      )
    }
    if (activeTab === 'references') {
      return (
        <button
          type="button"
          onClick={() => setAssetCapture({ tab: 'file' })}
          className={`${CLIENT_BTN_PRIMARY} h-7 py-0 shrink-0`}
        >
          <Plus className="w-3.5 h-3.5" />
          新增参考资产
        </button>
      )
    }
    if (activeTab === 'analysis') {
      if (isAnalyzingThis) {
        return (
          <button
            type="button"
            onClick={() => void cancelActiveRun()}
            className="h-7 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0"
          >
            <Square className="w-2.5 h-2.5 fill-current" />
            中止分析
          </button>
        )
      }
      return (
        <button
          type="button"
          disabled={isAgentRunning}
          onClick={() => void handleRunAnalysis()}
          className={`${CLIENT_BTN_PRIMARY} h-7 py-0 shrink-0`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          {draft.brandAnalysis ? '重新全局分析' : '生成全局分析'}
        </button>
      )
    }
    // Brand Profile tab primary CTA
    return (
      <button
        type="button"
        onClick={() => handleStartProject()}
        className={`${CLIENT_BTN_PRIMARY} h-7 py-0 shrink-0`}
      >
        <FolderPlus className="w-3.5 h-3.5" />
        新建项目
      </button>
    )
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Full-Page Workspace Sub-Header (44px) */}
      <div
        className={`h-11 shrink-0 px-4 border-b ${CLIENT_DIVIDER} bg-white/90 dark:bg-[#141518] flex items-center justify-between gap-3`}
      >
        {/* Left: Back + Quick Client Switcher + Save Status */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => void handleBack()}
            title="返回全部客户"
            className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">全部客户</span>
          </button>

          <span className="text-zinc-300 dark:text-zinc-700 shrink-0">/</span>

          <div className="inline-flex items-center gap-1.5 min-w-0">
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
            <select
              aria-label="切换客户档案"
              value={draft.id}
              onChange={(e) => void handleSwitchClient(e.target.value)}
              className="max-w-[190px] bg-transparent text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 outline-none truncate cursor-pointer hover:text-[#225d4e] dark:hover:text-emerald-300"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <span className="hidden 2xl:inline-flex items-center gap-1 text-[11px] text-zinc-400 tabular-nums shrink-0 ml-1">
            {status === 'saving' ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                保存中…
              </>
            ) : status === 'error' ? (
              <button
                type="button"
                onClick={() => void flush(true)}
                className="text-rose-500 hover:underline"
              >
                保存失败，点击重试
              </button>
            ) : status === 'dirty' ? (
              '待保存…'
            ) : (
              <>
                <Check className="w-3 h-3 text-[#225d4e] dark:text-emerald-400" />
                已保存 {formatShortTime(client.updatedAt)}
              </>
            )}
          </span>
        </div>

        {/* Center: 5-Tab Segmented Control */}
        <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[12px] shrink-0 overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="text-[11px] tabular-nums opacity-60">{tab.count}</span>
                )}
                {tab.hasDot && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400" />
                )}
              </button>
            )
          })}
        </div>

        {/* Right: Single Primary CTA + Overflow Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          {renderPrimaryCta()}

          <OverflowMenu
            label="客户更多操作"
            items={[
              {
                id: 'agent-chat',
                label: '在 Agent 中对话分析此客户',
                icon: <MessageSquare className="w-3.5 h-3.5" />,
                onSelect: () => {
                  void flush(false).then(() =>
                    openAgentWithClient(
                      draft.id,
                      `请结合「${draft.name}」的客户档案、我方与别家过往案例，帮我梳理下次线下活动的差异化破局方向。`
                    )
                  )
                }
              },
              {
                id: 'new-project',
                label: '为该客户新建项目',
                icon: <FolderPlus className="w-3.5 h-3.5" />,
                onSelect: () => handleStartProject()
              },
              {
                id: 'save-now',
                label: '立即保存 (⌘S)',
                icon: <Check className="w-3.5 h-3.5" />,
                onSelect: () => void flush(true)
              },
              {
                id: 'export-md',
                label: '导出全案档案 (.md)',
                icon: <Download className="w-3.5 h-3.5" />,
                onSelect: () => {
                  void flush(false).then(() => exportClientMarkdown(draft.id))
                }
              },
              {
                id: 'delete',
                label: '删除客户档案',
                icon: <Trash2 className="w-3.5 h-3.5" />,
                danger: true,
                dividerBefore: true,
                onSelect: () => {
                  if (window.confirm(`确定删除客户「${draft.name}」吗？其全部过往案例将一并删除。`)) {
                    onBack()
                    void deleteClient(draft.id)
                  }
                }
              }
            ]}
          />
        </div>
      </div>

      {/* Locally Scrolling Full-Page Body */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {activeTab === 'brand' && (
          <ClientBrandTab
            draft={draft}
            projects={clientProjects}
            onUpdate={update}
            onOpenNewProject={() => handleStartProject()}
          />
        )}

        {activeTab === 'stakeholders' && (
          <ClientStakeholdersTab
            draft={draft}
            onUpdate={update}
            onAddStakeholder={handleAddStakeholder}
          />
        )}

        {activeTab === 'cases' && (
          <ClientPastCasesTab
            draft={draft}
            clientProjects={clientProjects}
            clientAssets={clientAssets}
            onOpenNewCase={handleOpenNewCase}
            onEditCase={handleEditCase}
            onDeleteCase={handleDeleteCase}
            onArchiveProjectAsCase={handleArchiveProjectAsCase}
            onGoToAnalysis={() => setActiveTab('analysis')}
          />
        )}

        {activeTab === 'references' && (
          <ClientReferencesTab
            draft={draft}
            clientAssets={clientAssets}
            allLibraryItems={libraryItems}
            onUpdate={update}
            onCaptureAsset={(tab, initialUrl) => setAssetCapture({ tab, initialUrl })}
          />
        )}

        {activeTab === 'analysis' && (
          <ClientAnalysisTab
            draft={draft}
            clientProjects={clientProjects}
            clientAssets={clientAssets}
            focusInstruction={focusInstruction}
            onFocusInstructionChange={setFocusInstruction}
            onRunAnalysis={() => void handleRunAnalysis()}
            onGoToCases={() => setActiveTab('cases')}
            onStartProjectFromTheme={(preset) => handleStartProject(preset)}
          />
        )}
      </div>

      {/* Past Case Detail / Editor Drawer */}
      <ClientCaseDrawer
        open={Boolean(editingCase)}
        initialCase={editingCase}
        isNew={editingCaseIsNew}
        clientProjects={clientProjects}
        clientAssets={clientAssets}
        newlyLinkedAsset={newlyLinkedAsset}
        onClose={() => setEditingCase(null)}
        onSave={handleSaveCase}
        onDelete={handleDeleteCase}
        onRequestAddAsset={() => setAssetCapture({ tab: 'file', attachToCase: true })}
      />

      {/* Capture Reference Asset Modal (Pre-bound to this client) */}
      {assetCapture && (
        <AddAssetModal
          defaultTab={assetCapture.tab}
          initialUrl={assetCapture.initialUrl}
          presetClientIds={[draft.id]}
          onClose={() => setAssetCapture(null)}
          onCreated={handleAssetCreated}
        />
      )}
    </div>
  )
}
