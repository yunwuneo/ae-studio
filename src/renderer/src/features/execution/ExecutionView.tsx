import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  Download,
  Layers,
  Loader2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Wallet
} from 'lucide-react'
import type {
  BudgetItem,
  ExecutionSubView,
  MaterialItem,
  Project,
  TimelineMilestone
} from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

function formatCalendarDate(targetDate: string, daysBeforeEvent: number): string {
  if (!targetDate) return '开展日待定'
  const dt = new Date(targetDate)
  if (Number.isNaN(dt.getTime())) return '开展日待定'
  dt.setDate(dt.getDate() - daysBeforeEvent)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

interface ExecutionViewProps {
  project: Project
}

export const ExecutionView: React.FC<ExecutionViewProps> = ({ project }) => {
  const {
    executionSubView,
    setExecutionSubView,
    updateProject,
    runAgentTask,
    openCopilotWithPrompt,
    isAgentRunning,
    exportProject
  } = useWorkspaceStore()

  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null)
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null)
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null)
  const [notesExpanded, setNotesExpanded] = useState(false)

  useEffect(() => {
    setEditingBudgetId(null)
    setEditingMaterialId(null)
    setEditingMilestoneId(null)
    setNotesExpanded(false)
  }, [project.id])

  const { materials, budgetItems, milestones, summaryNotes } = project.execution

  const totalMin = budgetItems.reduce((sum, i) => sum + i.quantity * i.unitPriceMin, 0)
  const totalMax = budgetItems.reduce((sum, i) => sum + i.quantity * i.unitPriceMax, 0)
  const overBudget = totalMax > project.budgetMax
  const tightBudget = !overBudget && totalMax > project.budgetMax * 0.92
  const hasData = budgetItems.length > 0 || materials.length > 0

  const updateBudgetItem = (id: string, patch: Partial<BudgetItem>): void => {
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        budgetItems: budgetItems.map((b) => (b.id === id ? { ...b, ...patch } : b))
      }
    })
  }

  const addBudgetItem = (): void => {
    const next: BudgetItem = {
      id: `bud-${Date.now()}`,
      category: '补充科目',
      name: '新增预算分项',
      spec: '待补充制作或执行规格说明',
      quantity: 1,
      unit: '项',
      unitPriceMin: 5000,
      unitPriceMax: 8000,
      priority: 'recommended',
      notes: ''
    }
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        budgetItems: [...budgetItems, next]
      }
    })
    setEditingBudgetId(next.id)
  }

  const removeBudgetItem = (id: string): void => {
    if (editingBudgetId === id) setEditingBudgetId(null)
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        budgetItems: budgetItems.filter((b) => b.id !== id)
      }
    })
  }

  const updateMaterialItem = (id: string, patch: Partial<MaterialItem>): void => {
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        materials: materials.map((m) => (m.id === id ? { ...m, ...patch } : m))
      }
    })
  }

  const addMaterialItem = (): void => {
    const next: MaterialItem = {
      id: `mat-${Date.now()}`,
      zoneName: '新增空间分区',
      itemName: '新增点位物料',
      category: '展示制作',
      dimensions: '待复尺',
      craftSpec: '阻燃木作烤漆 / UV亚克力',
      quantity: 1,
      unit: '套',
      reusable: project.eventType === 'roadshow',
      leadTimeDays: 7,
      estimatedUnitPrice: 8000,
      notes: ''
    }
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        materials: [...materials, next]
      }
    })
    setEditingMaterialId(next.id)
  }

  const removeMaterialItem = (id: string): void => {
    if (editingMaterialId === id) setEditingMaterialId(null)
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        materials: materials.filter((m) => m.id !== id)
      }
    })
  }

  const updateMilestone = (id: string, patch: Partial<TimelineMilestone>): void => {
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        milestones: milestones.map((m) => (m.id === id ? { ...m, ...patch } : m))
      }
    })
  }

  const addMilestone = (): void => {
    const fresh: TimelineMilestone = {
      id: `ms-${Date.now()}`,
      phase: '筹备执行',
      title: '新增关键节点',
      daysBeforeEvent: 10,
      ownerRole: 'AE',
      deliverable: '确认记录 / 验收单',
      riskWarning: ''
    }
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        milestones: [...milestones, fresh].sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent)
      }
    })
    setEditingMilestoneId(fresh.id)
  }

  const removeMilestone = (id: string): void => {
    if (editingMilestoneId === id) setEditingMilestoneId(null)
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        milestones: milestones.filter((m) => m.id !== id)
      }
    })
  }

  const budgetUsagePct =
    project.budgetMax > 0 ? Math.min(130, Math.round((totalMax / project.budgetMax) * 100)) : 0

  const tabs: Array<{ key: ExecutionSubView; label: string; count: number; icon: React.ReactNode }> =
    [
      {
        key: 'budget',
        label: '报价估算',
        count: budgetItems.length,
        icon: <Wallet className="w-3.5 h-3.5" />
      },
      {
        key: 'materials',
        label: '物料点位',
        count: materials.length,
        icon: <Package className="w-3.5 h-3.5" />
      },
      {
        key: 'timeline',
        label: '倒排框架',
        count: milestones.length,
        icon: <CalendarClock className="w-3.5 h-3.5" />
      }
    ]

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#141518]">
      {/* Slim Sub-toolbar */}
      <div className="px-5 py-2 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/85 dark:bg-[#17181C] flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07]">
          {tabs.map((t) => {
            const active = executionSubView === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setExecutionSubView(t.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] transition-all ${
                  active
                    ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-semibold shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                <span className="text-[10.5px] font-mono opacity-60">{t.count}</span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isAgentRunning}
            onClick={() =>
              void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#202228] hover:border-[#225d4e]/50 disabled:opacity-45 text-[12px] text-zinc-700 dark:text-zinc-200 transition-colors"
          >
            {isAgentRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            重新拆解
          </button>

          <button
            type="button"
            disabled={!hasData}
            onClick={() => void exportProject('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12px] font-medium shadow-xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            导出 Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5 selectable">
        {!hasData ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto text-zinc-400">
            <div className="w-12 h-12 rounded-2xl bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center mb-3.5">
              <Layers className="w-6 h-6" />
            </div>
            <h3 className="text-[16px] font-semibold text-zinc-800 dark:text-zinc-100 mb-1.5">
              尚未生成初始落地框架
            </h3>
            <p className="text-[13px] leading-relaxed mb-5">
              一键将主推策略的空间分区与互动玩法拆解为报价估算表、物料清单与关键倒排节点，支持直接编辑与导出 Excel。
            </p>
            <button
              type="button"
              disabled={isAgentRunning}
              onClick={() =>
                void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[13px] font-medium shadow-xs"
            >
              <Sparkles className="w-4 h-4" />
              从主推策略拆解报价与物料
            </button>
          </div>
        ) : (
          <div className="max-w-[1160px] mx-auto space-y-5">
            {/* Clean Budget Health Card with Contextual AI Action */}
            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-5 space-y-3 shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                  <div>
                    <div className="text-[11px] font-medium text-zinc-400">估算总预算区间</div>
                    <div className="text-[22px] font-bold tabular-nums tracking-tight text-zinc-900 dark:text-zinc-50 mt-0.5">
                      ¥{totalMin.toLocaleString()} ~ ¥{totalMax.toLocaleString()}
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-[220px]">
                    <div className="flex items-center gap-2 text-[12px]">
                      <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                        目标 ¥{(project.budgetMin / 10000).toFixed(0)}万 - ¥
                        {(project.budgetMax / 10000).toFixed(0)}万
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          overBudget
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : tightBudget
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {overBudget ? '超出上限' : tightBudget ? '接近上限' : '安全区间'} (
                        {budgetUsagePct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, budgetUsagePct)}%` }}
                        className={`h-full rounded-full transition-all ${
                          overBudget
                            ? 'bg-rose-500'
                            : tightBudget
                              ? 'bg-amber-500'
                              : 'bg-[#225d4e] dark:bg-emerald-400'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                {/* Contextual AI Action right where the user sees budget pressure */}
                <div className="flex items-center gap-2 shrink-0">
                  {(overBudget || tightBudget) && (
                    <button
                      type="button"
                      disabled={isAgentRunning}
                      onClick={() =>
                        void runAgentTask({
                          projectId: project.id,
                          capability: 'execution_plan',
                          instruction:
                            '在保证核心视觉出片前提下，通过模块化复用与工艺替换，将整体预算压降约 15%'
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-[12px] font-medium transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      AI 压降预算 15%
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      openCopilotWithPrompt('请帮我核查当前报价与物料台账的漏项或可降本空间：')
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-zinc-50 dark:bg-white/[0.04] hover:border-[#225d4e]/50 text-[12px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    AI 核价优化
                  </button>
                </div>
              </div>

              {summaryNotes && (
                <div className="pt-2.5 border-t border-black/[0.05] dark:border-white/[0.06] flex items-start justify-between gap-3 text-[12px] text-zinc-500 dark:text-zinc-400">
                  <p className={notesExpanded ? 'leading-relaxed' : 'line-clamp-1'}>
                    {summaryNotes}
                  </p>
                  {summaryNotes.length > 68 && (
                    <button
                      type="button"
                      onClick={() => setNotesExpanded((v) => !v)}
                      className="text-[#225d4e] dark:text-emerald-300 shrink-0 hover:underline"
                    >
                      {notesExpanded ? '收起' : '展开说明'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* ==================== TAB 1: BUDGET TABLE ==================== */}
            {executionSubView === 'budget' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
                    分项报价明细
                    <span className="ml-2 text-[11.5px] font-normal text-zinc-400">
                      数值可直接修改，点击「编辑」可修改项目名称与规格
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={addBudgetItem}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1E2026] hover:border-[#225d4e] text-[12px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增分项
                  </button>
                </div>

                <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left border-collapse text-[12.5px]">
                    <thead>
                      <tr className="bg-zinc-50/85 dark:bg-white/[0.03] border-b border-black/[0.07] dark:border-white/[0.08] text-[11.5px] text-zinc-500">
                        <th className="py-2.5 px-4 font-medium">科目与规格说明</th>
                        <th className="py-2.5 px-3 font-medium w-[76px] text-right">数量</th>
                        <th className="py-2.5 px-3 font-medium w-[114px] text-right">单价下限</th>
                        <th className="py-2.5 px-3 font-medium w-[114px] text-right">单价上限</th>
                        <th className="py-2.5 px-3 font-medium w-[166px] text-right">小计区间</th>
                        <th className="py-2.5 px-3 font-medium w-[86px] text-center">优先级</th>
                        <th className="py-2.5 px-3 font-medium w-[82px] text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                      {budgetItems.map((item) => {
                        const isEditing = editingBudgetId === item.id
                        return (
                          <React.Fragment key={item.id}>
                            <tr className="group hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors">
                              <td className="py-3.5 px-4 align-top">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-1.5 py-px rounded bg-black/[0.05] dark:bg-white/[0.08] text-[10.5px] font-medium text-zinc-600 dark:text-zinc-300">
                                      {item.category}
                                    </span>
                                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                                      {item.name}
                                    </span>
                                  </div>
                                  {item.spec && (
                                    <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                      {item.spec}
                                    </p>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 align-top text-right">
                                <input
                                  type="number"
                                  min={1}
                                  value={item.quantity}
                                  onChange={(e) =>
                                    updateBudgetItem(item.id, {
                                      quantity: Number(e.target.value) || 1
                                    })
                                  }
                                  className="w-14 text-right bg-zinc-50 dark:bg-white/[0.05] border border-black/[0.09] dark:border-white/[0.11] hover:border-[#225d4e]/50 focus:border-[#225d4e] rounded-md px-2 py-1 tabular-nums outline-none transition-colors"
                                />
                              </td>
                              <td className="py-3.5 px-3 align-top text-right">
                                <input
                                  type="number"
                                  step={1000}
                                  value={item.unitPriceMin}
                                  onChange={(e) =>
                                    updateBudgetItem(item.id, {
                                      unitPriceMin: Number(e.target.value) || 0
                                    })
                                  }
                                  className="w-24 text-right bg-zinc-50 dark:bg-white/[0.05] border border-black/[0.09] dark:border-white/[0.11] hover:border-[#225d4e]/50 focus:border-[#225d4e] rounded-md px-2 py-1 tabular-nums outline-none transition-colors"
                                />
                              </td>
                              <td className="py-3.5 px-3 align-top text-right">
                                <input
                                  type="number"
                                  step={1000}
                                  value={item.unitPriceMax}
                                  onChange={(e) =>
                                    updateBudgetItem(item.id, {
                                      unitPriceMax: Number(e.target.value) || 0
                                    })
                                  }
                                  className="w-24 text-right bg-zinc-50 dark:bg-white/[0.05] border border-black/[0.09] dark:border-white/[0.11] hover:border-[#225d4e]/50 focus:border-[#225d4e] rounded-md px-2 py-1 tabular-nums outline-none transition-colors"
                                />
                              </td>
                              <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                ¥{(item.quantity * item.unitPriceMin).toLocaleString()} – ¥
                                {(item.quantity * item.unitPriceMax).toLocaleString()}
                              </td>
                              <td className="py-3.5 px-3 align-top text-center">
                                <button
                                  type="button"
                                  title="点击切换优先级"
                                  onClick={() => {
                                    const order: Array<BudgetItem['priority']> = [
                                      'must',
                                      'recommended',
                                      'optional'
                                    ]
                                    const next =
                                      order[(order.indexOf(item.priority) + 1) % order.length]
                                    updateBudgetItem(item.id, { priority: next })
                                  }}
                                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap ${
                                    item.priority === 'must'
                                      ? 'bg-[#225d4e]/12 text-[#225d4e] dark:bg-emerald-500/18 dark:text-emerald-300 hover:bg-[#225d4e]/20'
                                      : item.priority === 'recommended'
                                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
                                        : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-500 hover:bg-black/[0.09]'
                                  }`}
                                >
                                  <span>
                                    {item.priority === 'must'
                                      ? '必选'
                                      : item.priority === 'recommended'
                                        ? '推荐'
                                        : '备选'}
                                  </span>
                                  <ChevronDown className="w-3 h-3 opacity-60" />
                                </button>
                              </td>
                              <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingBudgetId(isEditing ? null : item.id)
                                    }
                                    title={isEditing ? '完成编辑' : '编辑名称与规格'}
                                    className={`p-1.5 rounded-md transition-colors ${
                                      isEditing
                                        ? 'bg-[#225d4e] text-white'
                                        : 'text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                                    }`}
                                  >
                                    {isEditing ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Pencil className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeBudgetItem(item.id)}
                                    title="删除此分项"
                                    className="p-1.5 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isEditing && (
                              <tr className="bg-zinc-50/90 dark:bg-white/[0.025]">
                                <td colSpan={7} className="px-4 py-3.5">
                                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-[12px]">
                                    <label className="md:col-span-3 space-y-1">
                                      <span className="text-[11px] text-zinc-400">科目分类</span>
                                      <input
                                        value={item.category}
                                        onChange={(e) =>
                                          updateBudgetItem(item.id, { category: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                                      />
                                    </label>
                                    <label className="md:col-span-4 space-y-1">
                                      <span className="text-[11px] text-zinc-400">项目名称</span>
                                      <input
                                        value={item.name}
                                        onChange={(e) =>
                                          updateBudgetItem(item.id, { name: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                                      />
                                    </label>
                                    <label className="md:col-span-5 space-y-1">
                                      <span className="text-[11px] text-zinc-400">规格与含项说明</span>
                                      <input
                                        value={item.spec}
                                        onChange={(e) =>
                                          updateBudgetItem(item.id, { spec: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                                      />
                                    </label>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: MATERIALS TABLE ==================== */}
            {executionSubView === 'materials' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
                    空间点位与物料制作台账
                    <span className="ml-2 text-[11.5px] font-normal text-zinc-400">
                      可直接发给工厂做初轮询价
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={addMaterialItem}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1E2026] hover:border-[#225d4e] text-[12px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增点位物料
                  </button>
                </div>

                <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left border-collapse text-[12.5px]">
                    <thead>
                      <tr className="bg-zinc-50/85 dark:bg-white/[0.03] border-b border-black/[0.07] dark:border-white/[0.08] text-[11.5px] text-zinc-500">
                        <th className="py-2.5 px-4 font-medium">分区与物料工艺</th>
                        <th className="py-2.5 px-3 font-medium w-[150px]">参考尺寸</th>
                        <th className="py-2.5 px-3 font-medium w-[80px] text-center">数量</th>
                        <th className="py-2.5 px-3 font-medium w-[84px] text-center">复用性</th>
                        <th className="py-2.5 px-3 font-medium w-[82px] text-center">工期</th>
                        <th className="py-2.5 px-3 font-medium w-[82px] text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                      {materials.map((m) => {
                        const isEditing = editingMaterialId === m.id
                        return (
                          <React.Fragment key={m.id}>
                            <tr className="hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors">
                              <td className="py-3.5 px-4 align-top">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-1.5 py-px rounded bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 text-[10.5px] font-medium">
                                      {m.zoneName}
                                    </span>
                                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                      {m.itemName}
                                    </span>
                                  </div>
                                  <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                    {m.craftSpec}
                                  </p>
                                  {m.notes && (
                                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                                      备注：{m.notes}
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 align-top text-zinc-600 dark:text-zinc-300">
                                {m.dimensions}
                              </td>
                              <td className="py-3.5 px-3 align-top text-center tabular-nums whitespace-nowrap">
                                {m.quantity} {m.unit}
                              </td>
                              <td className="py-3.5 px-3 align-top text-center">
                                <button
                                  type="button"
                                  title="点击切换复用属性"
                                  onClick={() =>
                                    updateMaterialItem(m.id, { reusable: !m.reusable })
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${
                                    m.reusable
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-500'
                                  }`}
                                >
                                  <RefreshCw className="w-2.5 h-2.5" />
                                  {m.reusable ? '可复用' : '单次'}
                                </button>
                              </td>
                              <td className="py-3.5 px-3 align-top text-center tabular-nums text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                                {m.leadTimeDays} 天
                              </td>
                              <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingMaterialId(isEditing ? null : m.id)
                                    }
                                    title={isEditing ? '完成编辑' : '编辑物料详情'}
                                    className={`p-1.5 rounded-md transition-colors ${
                                      isEditing
                                        ? 'bg-[#225d4e] text-white'
                                        : 'text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                                    }`}
                                  >
                                    {isEditing ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Pencil className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeMaterialItem(m.id)}
                                    title="删除此物料"
                                    className="p-1.5 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isEditing && (
                              <tr className="bg-zinc-50/90 dark:bg-white/[0.025]">
                                <td colSpan={6} className="px-4 py-3.5">
                                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-[12px]">
                                    <label className="md:col-span-3 space-y-1">
                                      <span className="text-[11px] text-zinc-400">所属分区</span>
                                      <input
                                        value={m.zoneName}
                                        onChange={(e) =>
                                          updateMaterialItem(m.id, { zoneName: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                                      />
                                    </label>
                                    <label className="md:col-span-4 space-y-1">
                                      <span className="text-[11px] text-zinc-400">物料名称</span>
                                      <input
                                        value={m.itemName}
                                        onChange={(e) =>
                                          updateMaterialItem(m.id, { itemName: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                                      />
                                    </label>
                                    <label className="md:col-span-3 space-y-1">
                                      <span className="text-[11px] text-zinc-400">参考尺寸</span>
                                      <input
                                        value={m.dimensions}
                                        onChange={(e) =>
                                          updateMaterialItem(m.id, { dimensions: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                                      />
                                    </label>
                                    <label className="md:col-span-1 space-y-1">
                                      <span className="text-[11px] text-zinc-400">数量</span>
                                      <input
                                        type="number"
                                        min={1}
                                        value={m.quantity}
                                        onChange={(e) =>
                                          updateMaterialItem(m.id, {
                                            quantity: Number(e.target.value) || 1
                                          })
                                        }
                                        className="w-full px-2 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none tabular-nums"
                                      />
                                    </label>
                                    <label className="md:col-span-1 space-y-1">
                                      <span className="text-[11px] text-zinc-400">工期(天)</span>
                                      <input
                                        type="number"
                                        min={1}
                                        value={m.leadTimeDays}
                                        onChange={(e) =>
                                          updateMaterialItem(m.id, {
                                            leadTimeDays: Number(e.target.value) || 1
                                          })
                                        }
                                        className="w-full px-2 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none tabular-nums"
                                      />
                                    </label>
                                    <label className="md:col-span-8 space-y-1">
                                      <span className="text-[11px] text-zinc-400">建议工艺说明</span>
                                      <input
                                        value={m.craftSpec}
                                        onChange={(e) =>
                                          updateMaterialItem(m.id, { craftSpec: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                                      />
                                    </label>
                                    <label className="md:col-span-4 space-y-1">
                                      <span className="text-[11px] text-zinc-400">备注</span>
                                      <input
                                        value={m.notes}
                                        onChange={(e) =>
                                          updateMaterialItem(m.id, { notes: e.target.value })
                                        }
                                        placeholder="打样或进场提醒…"
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                                      />
                                    </label>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ==================== TAB 3: TIMELINE RAIL ==================== */}
            {executionSubView === 'timeline' && (
              <div className="max-w-4xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
                    关键倒排里程碑
                    <span className="ml-2 text-[11.5px] font-normal text-zinc-400">
                      目标开展日：{project.targetDate || '待定'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={addMilestone}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1E2026] hover:border-[#225d4e] text-[12px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增里程碑
                  </button>
                </div>

                <div className="relative pl-6 space-y-3 before:absolute before:left-[9px] before:top-4 before:bottom-4 before:w-px before:bg-black/[0.1] dark:before:bg-white/[0.1]">
                  {milestones.map((ms) => {
                    const isEditing = editingMilestoneId === ms.id
                    return (
                      <div key={ms.id} className="relative">
                        <span className="absolute -left-[19px] top-5 w-2.5 h-2.5 rounded-full bg-[#225d4e] dark:bg-emerald-400 ring-4 ring-[#F7F7F5] dark:ring-[#141518]" />
                        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-4 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded-md bg-[#225d4e] text-white font-mono text-[11.5px] font-bold">
                                D-{ms.daysBeforeEvent}
                              </span>
                              <span className="text-[12px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                                {formatCalendarDate(project.targetDate, ms.daysBeforeEvent)}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-black/[0.045] dark:bg-white/[0.08] text-[11px] text-zinc-600 dark:text-zinc-300">
                                {ms.phase}
                              </span>
                              <h4 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
                                {ms.title}
                              </h4>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-white/[0.06] text-[11px] text-zinc-600 dark:text-zinc-300">
                                {ms.ownerRole}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingMilestoneId(isEditing ? null : ms.id)
                                }
                                className={`p-1.5 rounded-md transition-colors ${
                                  isEditing
                                    ? 'bg-[#225d4e] text-white'
                                    : 'text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                                }`}
                                title={isEditing ? '完成编辑' : '编辑节点'}
                              >
                                {isEditing ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Pencil className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeMilestone(ms.id)}
                                title="删除节点"
                                className="p-1.5 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isEditing ? (
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.07] text-[12px]">
                              <label className="sm:col-span-2 space-y-1">
                                <span className="text-[11px] text-zinc-400">提前天数</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={ms.daysBeforeEvent}
                                  onChange={(e) =>
                                    updateMilestone(ms.id, {
                                      daysBeforeEvent: Math.max(0, Number(e.target.value) || 0)
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums"
                                />
                              </label>
                              <label className="sm:col-span-3 space-y-1">
                                <span className="text-[11px] text-zinc-400">阶段</span>
                                <input
                                  value={ms.phase}
                                  onChange={(e) =>
                                    updateMilestone(ms.id, { phase: e.target.value })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-zinc-50 dark:bg-[#141518] outline-none"
                                />
                              </label>
                              <label className="sm:col-span-4 space-y-1">
                                <span className="text-[11px] text-zinc-400">节点名称</span>
                                <input
                                  value={ms.title}
                                  onChange={(e) =>
                                    updateMilestone(ms.id, { title: e.target.value })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-zinc-50 dark:bg-[#141518] outline-none"
                                />
                              </label>
                              <label className="sm:col-span-3 space-y-1">
                                <span className="text-[11px] text-zinc-400">负责角色</span>
                                <input
                                  value={ms.ownerRole}
                                  onChange={(e) =>
                                    updateMilestone(ms.id, { ownerRole: e.target.value })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-zinc-50 dark:bg-[#141518] outline-none"
                                />
                              </label>
                              <label className="sm:col-span-6 space-y-1">
                                <span className="text-[11px] text-zinc-400">关键交付物</span>
                                <input
                                  value={ms.deliverable}
                                  onChange={(e) =>
                                    updateMilestone(ms.id, { deliverable: e.target.value })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-zinc-50 dark:bg-[#141518] outline-none"
                                />
                              </label>
                              <label className="sm:col-span-6 space-y-1">
                                <span className="text-[11px] text-zinc-400">风险提示</span>
                                <input
                                  value={ms.riskWarning}
                                  onChange={(e) =>
                                    updateMilestone(ms.id, { riskWarning: e.target.value })
                                  }
                                  placeholder="填写报馆或打样红线…"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/12 bg-zinc-50 dark:bg-[#141518] outline-none"
                                />
                              </label>
                            </div>
                          ) : (
                            <div className="space-y-1 text-[12.5px]">
                              <div className="text-zinc-600 dark:text-zinc-300">
                                <span className="text-zinc-400 mr-1">交付物：</span>
                                {ms.deliverable}
                              </div>
                              {ms.riskWarning && (
                                <div className="flex items-start gap-1.5 text-[12px] text-amber-700 dark:text-amber-300">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                  <span>{ms.riskWarning}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
