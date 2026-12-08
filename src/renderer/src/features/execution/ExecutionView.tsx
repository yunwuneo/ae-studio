import React from 'react'
import {
  AlertTriangle,
  CalendarClock,
  Download,
  Layers,
  Loader2,
  Package,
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
    isAgentRunning,
    exportProject
  } = useWorkspaceStore()

  const { materials, budgetItems, milestones, summaryNotes } = project.execution

  const totalMin = budgetItems.reduce((sum, i) => sum + i.quantity * i.unitPriceMin, 0)
  const totalMax = budgetItems.reduce((sum, i) => sum + i.quantity * i.unitPriceMax, 0)
  const overBudget = totalMax > project.budgetMax
  const tightBudget = !overBudget && totalMax > project.budgetMax * 0.92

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
      spec: '待补充规格',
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
  }

  const removeBudgetItem = (id: string): void => {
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
  }

  const removeMaterialItem = (id: string): void => {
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
  }

  const removeMilestone = (id: string): void => {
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
        label: '初始报价估算表',
        count: budgetItems.length,
        icon: <Wallet className="w-3.5 h-3.5" />
      },
      {
        key: 'materials',
        label: '物料与空间点位清单',
        count: materials.length,
        icon: <Package className="w-3.5 h-3.5" />
      },
      {
        key: 'timeline',
        label: '初步倒排框架',
        count: milestones.length,
        icon: <CalendarClock className="w-3.5 h-3.5" />
      }
    ]

  return (
    <div className="h-full flex flex-col overflow-hidden bg-white dark:bg-[#141518]">
      {/* Top Toolbar + Budget Health Meter */}
      <div className="px-6 py-3 border-b border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/60 dark:bg-[#17181C] flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.055] dark:bg-white/[0.07]">
          {tabs.map((t) => {
            const active = executionSubView === t.key
            return (
              <button
                key={t.key}
                onClick={() => setExecutionSubView(t.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] transition-all ${
                  active
                    ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-semibold shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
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
            disabled={isAgentRunning}
            onClick={() =>
              void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12px] font-medium shadow-xs"
          >
            {isAgentRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            从主推策略重新拆解
          </button>

          <button
            onClick={() => void exportProject('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#202228] hover:bg-zinc-50 text-[12px] text-zinc-700 dark:text-zinc-200"
          >
            <Download className="w-3.5 h-3.5" />
            导出 Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Budget KPI Banner */}
      <div className="px-6 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] grid grid-cols-12 gap-4 items-center bg-white dark:bg-[#16171B]">
        <div className="col-span-4">
          <div className="text-[11px] text-zinc-400 uppercase tracking-wider">估算总预算区间</div>
          <div className="text-[20px] font-bold tabular-nums text-zinc-900 dark:text-zinc-100 mt-0.5">
            ¥{totalMin.toLocaleString()} ~ ¥{totalMax.toLocaleString()}
          </div>
        </div>
        <div className="col-span-4">
          <div className="text-[11px] text-zinc-400 uppercase tracking-wider">
            Brief 预算红线对比
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[12.5px] tabular-nums text-zinc-600 dark:text-zinc-300">
              目标 ¥{project.budgetMin.toLocaleString()} - ¥{project.budgetMax.toLocaleString()}
            </span>
            {budgetItems.length > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  overBudget
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : tightBudget
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {overBudget ? '超出红线预警' : tightBudget ? '接近上限' : '落在安全区间'} ({budgetUsagePct}%)
              </span>
            )}
          </div>
          {budgetItems.length > 0 && (
            <div className="mt-1.5 h-1.5 w-full max-w-[260px] rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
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
          )}
        </div>
        <div className="col-span-4 text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          {summaryNotes || '点击「从主推策略重新拆解」自动映射点位、报价与倒排框架。'}
        </div>
      </div>

      {/* Main Ledger Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5 selectable">
        {budgetItems.length === 0 && materials.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto text-zinc-400">
            <Layers className="w-10 h-10 mb-3 opacity-30" />
            <h3 className="text-[15px] font-semibold text-zinc-700 dark:text-zinc-200 mb-1">
              尚未生成初始落地框架
            </h3>
            <p className="text-[12.5px] leading-relaxed mb-4">
              完成策略构思后，一键将空间分区与互动玩法拆解为报价估算表、点位物料清单与关键倒排节点，支持直接编辑并导出标准 Excel。
            </p>
            <button
              disabled={isAgentRunning}
              onClick={() =>
                void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#225d4e] text-white text-[13px] font-medium"
            >
              <Sparkles className="w-4 h-4" />
              立即拆解报价、物料与倒排
            </button>
          </div>
        ) : (
          <>
            {executionSubView === 'budget' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-100">
                    分项报价估算明细（可直接单击数值微调，实时汇总）
                  </span>
                  <button
                    onClick={addBudgetItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增分项
                  </button>
                </div>

                <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] overflow-hidden">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-zinc-50 dark:bg-white/[0.04] border-b border-black/[0.07] dark:border-white/[0.08] text-zinc-500">
                        <th className="py-2.5 px-3 font-medium w-[170px]">科目分类</th>
                        <th className="py-2.5 px-3 font-medium">项目与规格说明</th>
                        <th className="py-2.5 px-3 font-medium w-[72px] text-right">数量</th>
                        <th className="py-2.5 px-3 font-medium w-[115px] text-right">单价下限 (¥)</th>
                        <th className="py-2.5 px-3 font-medium w-[115px] text-right">单价上限 (¥)</th>
                        <th className="py-2.5 px-3 font-medium w-[150px] text-right">小计区间</th>
                        <th className="py-2.5 px-2 font-medium w-[70px] text-center">优先级</th>
                        <th className="py-2.5 px-2 w-[36px]" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                      {budgetItems.map((item) => (
                        <tr key={item.id} className="hover:bg-zinc-50/70 dark:hover:bg-white/[0.02]">
                          <td className="py-2.5 px-3 align-top">
                            <input
                              value={item.category}
                              onChange={(e) => updateBudgetItem(item.id, { category: e.target.value })}
                              className="w-full bg-transparent font-medium text-zinc-800 dark:text-zinc-100 outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 align-top space-y-0.5">
                            <input
                              value={item.name}
                              onChange={(e) => updateBudgetItem(item.id, { name: e.target.value })}
                              className="w-full bg-transparent font-medium text-zinc-900 dark:text-zinc-100 outline-none"
                            />
                            <input
                              value={item.spec}
                              onChange={(e) => updateBudgetItem(item.id, { spec: e.target.value })}
                              className="w-full bg-transparent text-[11px] text-zinc-400 outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 align-top text-right">
                            <input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) =>
                                updateBudgetItem(item.id, { quantity: Number(e.target.value) || 1 })
                              }
                              className="w-14 text-right bg-zinc-50 dark:bg-white/[0.05] rounded px-1.5 py-0.5 tabular-nums outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 align-top text-right">
                            <input
                              type="number"
                              step={1000}
                              value={item.unitPriceMin}
                              onChange={(e) =>
                                updateBudgetItem(item.id, {
                                  unitPriceMin: Number(e.target.value) || 0
                                })
                              }
                              className="w-24 text-right bg-zinc-50 dark:bg-white/[0.05] rounded px-1.5 py-0.5 tabular-nums outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 align-top text-right">
                            <input
                              type="number"
                              step={1000}
                              value={item.unitPriceMax}
                              onChange={(e) =>
                                updateBudgetItem(item.id, {
                                  unitPriceMax: Number(e.target.value) || 0
                                })
                              }
                              className="w-24 text-right bg-zinc-50 dark:bg-white/[0.05] rounded px-1.5 py-0.5 tabular-nums outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 align-top text-right font-mono tabular-nums font-semibold text-zinc-800 dark:text-zinc-100">
                            ¥{(item.quantity * item.unitPriceMin).toLocaleString()} - ¥
                            {(item.quantity * item.unitPriceMax).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2 align-top text-center">
                            <button
                              onClick={() => {
                                const order: Array<BudgetItem['priority']> = [
                                  'must',
                                  'recommended',
                                  'optional'
                                ]
                                const next = order[(order.indexOf(item.priority) + 1) % order.length]
                                updateBudgetItem(item.id, { priority: next })
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                                item.priority === 'must'
                                  ? 'bg-[#225d4e]/12 text-[#225d4e] dark:text-emerald-300'
                                  : item.priority === 'recommended'
                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                    : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-500'
                              }`}
                            >
                              {item.priority === 'must'
                                ? '必选'
                                : item.priority === 'recommended'
                                  ? '推荐'
                                  : '备选'}
                            </button>
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <button
                              onClick={() => removeBudgetItem(item.id)}
                              className="p-1 text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {executionSubView === 'materials' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-100">
                    初始空间点位与物料制作台账（可直接发给工厂做初轮询价）
                  </span>
                  <button
                    onClick={addMaterialItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增点位物料
                  </button>
                </div>

                <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] overflow-hidden">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-zinc-50 dark:bg-white/[0.04] border-b border-black/[0.07] dark:border-white/[0.08] text-zinc-500">
                        <th className="py-2.5 px-3 font-medium w-[170px]">所属分区</th>
                        <th className="py-2.5 px-3 font-medium">物料名称与建议工艺</th>
                        <th className="py-2.5 px-3 font-medium w-[160px]">参考尺寸</th>
                        <th className="py-2.5 px-3 font-medium w-[75px] text-center">数量</th>
                        <th className="py-2.5 px-3 font-medium w-[80px] text-center">可复用</th>
                        <th className="py-2.5 px-3 font-medium w-[80px] text-center">制作工期</th>
                        <th className="py-2.5 px-2 w-[36px]" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                      {materials.map((m) => (
                        <tr key={m.id} className="hover:bg-zinc-50/70 dark:hover:bg-white/[0.02]">
                          <td className="py-2.5 px-3 align-top font-medium text-[#225d4e] dark:text-emerald-400">
                            <input
                              value={m.zoneName}
                              onChange={(e) => updateMaterialItem(m.id, { zoneName: e.target.value })}
                              className="w-full bg-transparent outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 align-top space-y-1">
                            <input
                              value={m.itemName}
                              onChange={(e) => updateMaterialItem(m.id, { itemName: e.target.value })}
                              className="w-full bg-transparent font-medium text-zinc-900 dark:text-zinc-100 outline-none"
                            />
                            <input
                              value={m.craftSpec}
                              onChange={(e) => updateMaterialItem(m.id, { craftSpec: e.target.value })}
                              className="w-full bg-transparent text-[11.5px] text-zinc-500 outline-none"
                            />
                            {m.notes && (
                              <div className="text-[11px] text-amber-700 dark:text-amber-300">
                                备注：{m.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-top text-zinc-600 dark:text-zinc-300">
                            <input
                              value={m.dimensions}
                              onChange={(e) =>
                                updateMaterialItem(m.id, { dimensions: e.target.value })
                              }
                              className="w-full bg-transparent outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3 align-top text-center tabular-nums">
                            {m.quantity} {m.unit}
                          </td>
                          <td className="py-2.5 px-3 align-top text-center">
                            <button
                              onClick={() => updateMaterialItem(m.id, { reusable: !m.reusable })}
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                                m.reusable
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-400'
                              }`}
                            >
                              <RefreshCw className="w-2.5 h-2.5" />
                              {m.reusable ? '可复用' : '单次'}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 align-top text-center tabular-nums text-zinc-500">
                            {m.leadTimeDays} 天
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <button
                              onClick={() => removeMaterialItem(m.id)}
                              className="p-1 text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {executionSubView === 'timeline' && (
              <div className="max-w-4xl space-y-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-100">
                    关键倒排里程碑（目标开展日：{project.targetDate || '待定'}，已自动换算具体日历日期）
                  </div>
                  <button
                    onClick={addMilestone}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增里程碑
                  </button>
                </div>
                {milestones.map((ms) => (
                  <div
                    key={ms.id}
                    className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/70 dark:bg-[#1B1D22] p-4 flex items-start gap-4 group"
                  >
                    <div className="w-28 shrink-0 text-center space-y-1">
                      <div className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-[#225d4e] text-white font-mono text-[12px] font-bold w-full">
                        <span>D-</span>
                        <input
                          type="number"
                          min={0}
                          value={ms.daysBeforeEvent}
                          onChange={(e) =>
                            updateMilestone(ms.id, {
                              daysBeforeEvent: Math.max(0, Number(e.target.value) || 0)
                            })
                          }
                          className="w-9 bg-transparent text-center outline-none tabular-nums"
                        />
                      </div>
                      <div className="text-[11px] font-mono tabular-nums font-medium text-zinc-600 dark:text-zinc-300">
                        {formatCalendarDate(project.targetDate, ms.daysBeforeEvent)}
                      </div>
                      <input
                        value={ms.phase}
                        onChange={(e) => updateMilestone(ms.id, { phase: e.target.value })}
                        className="w-full text-center bg-transparent text-[10.5px] text-zinc-400 outline-none"
                      />
                    </div>

                    <div className="flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          value={ms.title}
                          onChange={(e) => updateMilestone(ms.id, { title: e.target.value })}
                          className="flex-1 bg-transparent text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 outline-none"
                        />
                        <input
                          value={ms.ownerRole}
                          onChange={(e) => updateMilestone(ms.id, { ownerRole: e.target.value })}
                          className="w-32 text-right px-2 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] text-[11px] text-zinc-600 dark:text-zinc-300 outline-none shrink-0"
                        />
                        <button
                          onClick={() => removeMilestone(ms.id)}
                          title="删除节点"
                          className="p-1 text-zinc-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-zinc-600 dark:text-zinc-300">
                        <span className="text-zinc-400 shrink-0">交付物：</span>
                        <input
                          value={ms.deliverable}
                          onChange={(e) => updateMilestone(ms.id, { deliverable: e.target.value })}
                          className="flex-1 bg-transparent outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 text-[11.5px] text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <input
                          value={ms.riskWarning}
                          onChange={(e) => updateMilestone(ms.id, { riskWarning: e.target.value })}
                          placeholder="填写风险提示或报馆/打样红线…"
                          className="flex-1 bg-transparent outline-none placeholder:text-amber-700/40"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
