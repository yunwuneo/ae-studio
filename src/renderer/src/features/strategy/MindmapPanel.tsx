import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance
} from '@xyflow/react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Loader2,
  PanelRight,
  Plus,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import type { MindmapNodeCategory, MindmapNodeItem, Project } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

interface MindmapPanelProps {
  project: Project
}

const CATEGORY_STYLE: Record<
  MindmapNodeCategory,
  { dot: string; label: string; border: string; bg: string }
> = {
  root: {
    dot: 'bg-emerald-300',
    label: '核心命题',
    border: 'border-[#225d4e]',
    bg: 'bg-[#225d4e] text-white'
  },
  insight: {
    dot: 'bg-indigo-500',
    label: '策略洞察',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  },
  zone: {
    dot: 'bg-emerald-500',
    label: '空间分区',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  },
  mechanic: {
    dot: 'bg-amber-500',
    label: '互动机制',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  },
  viral: {
    dot: 'bg-rose-500',
    label: '传播钩子',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  },
  material: {
    dot: 'bg-sky-500',
    label: '物料触点',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  }
}

type CustomNodeData = {
  item: MindmapNodeItem
  isSelected: boolean
  childCount: number
  isCollapsed: boolean
  onToggleCollapse: (id: string) => void
}

const StrategyMindNode: React.FC<NodeProps<Node<CustomNodeData>>> = ({ data }) => {
  const { item, isSelected, childCount, isCollapsed, onToggleCollapse } = data
  const style = CATEGORY_STYLE[item.category]
  const isRoot = item.category === 'root'

  return (
    <div
      className={`w-[264px] rounded-xl border px-3.5 py-3 shadow-xs transition-all ${style.bg} ${
        isSelected
          ? 'ring-2 ring-[#225d4e] dark:ring-emerald-400 border-[#225d4e] shadow-md'
          : `${style.border} hover:border-[#225d4e]/50`
      } ${!item.adopted ? 'opacity-45 border-dashed' : ''}`}
    >
      {!isRoot && (
        <Handle
          type="target"
          position={Position.Left}
          className="!w-2 !h-2 !bg-zinc-400 !border-0"
        />
      )}

      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium opacity-80">
          <span className={`w-2 h-2 rounded-full ${style.dot}`} />
          <span>{style.label}</span>
        </span>

        <div className="flex items-center gap-1">
          {item.costTag && (
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded ${
                isRoot
                  ? 'bg-white/15 text-emerald-100'
                  : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-500 dark:text-zinc-300'
              }`}
            >
              {item.costTag}
            </span>
          )}

          {!isRoot && childCount > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onToggleCollapse(item.id)
              }}
              title={isCollapsed ? '展开子节点' : '收起子节点'}
              className="nodrag inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-black/[0.05] dark:bg-white/[0.09] text-zinc-600 dark:text-zinc-300 hover:bg-[#225d4e]/15 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
              <span>{childCount}</span>
            </button>
          )}
        </div>
      </div>

      <div className="text-[13px] font-semibold leading-snug">{item.title}</div>

      {item.detail && (
        <div
          className={`text-[11.5px] mt-1 leading-relaxed line-clamp-2 ${
            isRoot ? 'text-emerald-100/90' : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          {item.detail}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!w-2 !h-2 !bg-zinc-400 !border-0"
      />
    </div>
  )
}

const nodeTypes = { strategyNode: StrategyMindNode }

function computeTreeLayout(
  allItems: MindmapNodeItem[],
  collapsedIds: Set<string>,
  selectedId: string | null,
  onToggleCollapse: (id: string) => void
): {
  nodes: Array<Node<CustomNodeData>>
  edges: Edge[]
} {
  if (allItems.length === 0) return { nodes: [], edges: [] }

  const childrenMap = new Map<string, MindmapNodeItem[]>()
  for (const item of allItems) {
    const key = item.parentId ?? '__ROOT__'
    const arr = childrenMap.get(key) || []
    arr.push(item)
    childrenMap.set(key, arr)
  }

  const countDescendants = (id: string): number => {
    const kids = childrenMap.get(id) || []
    return kids.reduce((acc, k) => acc + 1 + countDescendants(k.id), 0)
  }

  const roots = childrenMap.get('__ROOT__') || [allItems[0]]
  const visibleItems: MindmapNodeItem[] = []
  const visited = new Set<string>()

  const collectVisible = (item: MindmapNodeItem): void => {
    if (visited.has(item.id)) return
    visited.add(item.id)
    visibleItems.push(item)
    if (collapsedIds.has(item.id)) return
    for (const kid of childrenMap.get(item.id) || []) {
      collectVisible(kid)
    }
  }
  for (const r of roots) collectVisible(r)

  const positions = new Map<string, { x: number; y: number }>()
  const X_GAP = 324
  const Y_GAP = 124
  let leafCursor = 0

  const place = (item: MindmapNodeItem, depth: number): number => {
    const kids = collapsedIds.has(item.id) ? [] : childrenMap.get(item.id) || []
    if (kids.length === 0) {
      const y = leafCursor * Y_GAP
      leafCursor += 1
      positions.set(item.id, { x: depth * X_GAP, y })
      return y
    }
    const childYs = kids.map((k) => place(k, depth + 1))
    const midY = (childYs[0] + childYs[childYs.length - 1]) / 2
    positions.set(item.id, { x: depth * X_GAP, y: midY })
    return midY
  }

  for (const r of roots) {
    place(r, 0)
  }

  const visibleIdSet = new Set(visibleItems.map((i) => i.id))
  const edges: Edge[] = visibleItems
    .filter((i) => i.parentId && visibleIdSet.has(i.parentId))
    .map((i) => ({
      id: `edge-${i.parentId}-${i.id}`,
      source: i.parentId!,
      target: i.id,
      type: 'smoothstep',
      animated: false,
      style: { stroke: '#9ca3af', strokeWidth: 1.5 }
    }))

  return {
    nodes: visibleItems.map((item) => ({
      id: item.id,
      type: 'strategyNode',
      position: positions.get(item.id) || { x: 0, y: 0 },
      data: {
        item,
        isSelected: item.id === selectedId,
        childCount: countDescendants(item.id),
        isCollapsed: collapsedIds.has(item.id),
        onToggleCollapse
      }
    })),
    edges
  }
}

export const MindmapPanel: React.FC<MindmapPanelProps> = ({ project }) => {
  const {
    selectedMindmapNodeId,
    setSelectedMindmapNodeId,
    updateProject,
    runAgentTask,
    isAgentRunning
  } = useWorkspaceStore()

  const [aiInstruction, setAiInstruction] = useState('')
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set())
  const flowInstanceRef = useRef<ReactFlowInstance<Node<CustomNodeData>, Edge> | null>(null)

  useEffect(() => {
    setCollapsedIds(new Set())
  }, [project.id])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      flowInstanceRef.current?.fitView({ padding: 0.2, duration: 220 })
    }, 30)
    return () => window.clearTimeout(timer)
  }, [collapsedIds, project.id])

  const selectedNode =
    project.mindmap.nodes.find((n) => n.id === selectedMindmapNodeId) ||
    project.mindmap.nodes[0] ||
    null

  const collapsibleBranchIds = useMemo(() => {
    const parentCounts = new Map<string, number>()
    for (const n of project.mindmap.nodes) {
      if (n.parentId) parentCounts.set(n.parentId, (parentCounts.get(n.parentId) || 0) + 1)
    }
    return project.mindmap.nodes
      .filter((n) => n.parentId !== null && (parentCounts.get(n.id) || 0) > 0)
      .map((n) => n.id)
  }, [project.mindmap.nodes])

  const allBranchesCollapsed =
    collapsibleBranchIds.length > 0 && collapsibleBranchIds.every((id) => collapsedIds.has(id))

  const toggleCollapseNode = (id: string): void => {
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleCollapseAll = (): void => {
    if (allBranchesCollapsed) {
      setCollapsedIds(new Set())
    } else {
      setCollapsedIds(new Set(collapsibleBranchIds))
    }
  }

  const { nodes, edges } = useMemo(
    () =>
      computeTreeLayout(
        project.mindmap.nodes,
        collapsedIds,
        selectedNode?.id ?? null,
        toggleCollapseNode
      ),
    [project.mindmap.nodes, collapsedIds, selectedNode?.id]
  )

  const patchNode = (nodeId: string, patch: Partial<MindmapNodeItem>): void => {
    const nextNodes = project.mindmap.nodes.map((n) =>
      n.id === nodeId ? { ...n, ...patch } : n
    )
    void updateProject({
      ...project,
      mindmap: { nodes: nextNodes }
    })
  }

  const handleAddChild = (): void => {
    if (!selectedNode) return
    const child: MindmapNodeItem = {
      id: `node-custom-${Date.now()}`,
      parentId: selectedNode.id,
      category: selectedNode.category === 'root' ? 'zone' : selectedNode.category,
      title: '新创意分支节点',
      detail: '在右侧面板补充节点详情，或让 AI 直接扩写',
      adopted: true
    }
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      next.delete(selectedNode.id)
      return next
    })
    void updateProject({
      ...project,
      mindmap: { nodes: [...project.mindmap.nodes, child] }
    })
    setSelectedMindmapNodeId(child.id)
    setInspectorOpen(true)
  }

  const handleDeleteNode = (): void => {
    if (!selectedNode || selectedNode.parentId === null) return
    const toRemove = new Set<string>([selectedNode.id])
    let grew = true
    while (grew) {
      grew = false
      for (const n of project.mindmap.nodes) {
        if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
          toRemove.add(n.id)
          grew = true
        }
      }
    }
    const nextNodes = project.mindmap.nodes.filter((n) => !toRemove.has(n.id))
    void updateProject({
      ...project,
      mindmap: { nodes: nextNodes }
    })
    setSelectedMindmapNodeId(nextNodes[0]?.id ?? null)
  }

  const handleRefineNode = (customPrompt?: string, expandChildren?: boolean): void => {
    if (!selectedNode || isAgentRunning) return
    const text = (customPrompt ?? aiInstruction).trim()
    if (!text) return
    if (!customPrompt) setAiInstruction('')
    void runAgentTask({
      projectId: project.id,
      capability: 'creative_refine',
      targetNodeId: selectedNode.id,
      instruction: text,
      expandChildren
    })
  }

  if (project.mindmap.nodes.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-zinc-400">
        <p className="text-[13px]">
          请先在「策略方向」中生成或选定一套方案，系统将自动构建交互式思维导图。
        </p>
      </div>
    )
  }

  const adoptedCount = project.mindmap.nodes.filter((n) => n.adopted).length

  return (
    <div className="h-full flex overflow-hidden">
      {/* Interactive React Flow Mindmap Canvas */}
      <div className="flex-1 h-full relative bg-[#F7F7F5] dark:bg-[#121316]">
        {/* Slim Single-Line Canvas Controls (Zero duplicate CTA) */}
        <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/92 dark:bg-[#1C1D22]/92 backdrop-blur-md border border-black/[0.08] dark:border-white/[0.1] shadow-xs text-[11.5px] text-zinc-600 dark:text-zinc-300">
            <span className="font-semibold text-zinc-800 dark:text-zinc-100 tabular-nums">
              已采纳 {adoptedCount}/{project.mindmap.nodes.length}
            </span>
            {collapsibleBranchIds.length > 0 && (
              <>
                <span className="h-3.5 w-px bg-black/[0.1] dark:bg-white/[0.12] mx-1" />
                <button
                  type="button"
                  onClick={toggleCollapseAll}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-zinc-600 dark:text-zinc-300 transition-colors"
                >
                  {allBranchesCollapsed ? (
                    <>
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                      展开全部
                    </>
                  ) : (
                    <>
                      <ChevronsDownUp className="w-3.5 h-3.5" />
                      仅看主干
                    </>
                  )}
                </button>
              </>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddChild}
              disabled={!selectedNode}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/92 dark:bg-[#1C1D22]/92 backdrop-blur-md border border-black/[0.08] dark:border-white/[0.1] hover:border-[#225d4e] text-zinc-700 dark:text-zinc-200 text-[11.5px] font-medium shadow-xs disabled:opacity-40 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              新增子节点
            </button>

            {!inspectorOpen && selectedNode && (
              <button
                type="button"
                onClick={() => setInspectorOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[11.5px] font-medium shadow-xs transition-colors"
              >
                <PanelRight className="w-3.5 h-3.5" />
                编辑节点
              </button>
            )}
          </div>
        </div>

        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onInit={(inst) => {
            flowInstanceRef.current = inst
          }}
          onNodeClick={(_e, node) => {
            setSelectedMindmapNodeId(node.id)
            setInspectorOpen(true)
          }}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.35}
          maxZoom={1.5}
        >
          <Background gap={22} size={1} color="rgba(120,120,128,0.16)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {/* Collapsible Right Node Inspector */}
      {inspectorOpen && selectedNode && (
        <div className="w-[320px] shrink-0 border-l border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#18191E] flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
              节点编辑与 AI 深化
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleAddChild}
                title="在此节点下添加子节点"
                className="p-1.5 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-zinc-600 dark:text-zinc-300"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {selectedNode.parentId !== null && (
                <button
                  type="button"
                  onClick={handleDeleteNode}
                  title="删除当前节点"
                  className="p-1.5 rounded-md hover:bg-rose-500/10 text-zinc-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                title="收起编辑面板"
                className="p-1.5 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {/* Section 1: Node Content */}
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">节点标题</label>
                <input
                  value={selectedNode.title}
                  onChange={(e) => patchNode(selectedNode.id, { title: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[13px] font-medium outline-none focus:border-[#225d4e]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  详细内容与工艺 / 玩法说明
                </label>
                <textarea
                  rows={5}
                  value={selectedNode.detail}
                  onChange={(e) => patchNode(selectedNode.id, { detail: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12.5px] leading-relaxed outline-none focus:border-[#225d4e] selectable"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-400 mb-1">类别</label>
                  <select
                    value={selectedNode.category}
                    onChange={(e) =>
                      patchNode(selectedNode.id, {
                        category: e.target.value as MindmapNodeCategory
                      })
                    }
                    disabled={selectedNode.parentId === null}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12px] outline-none"
                  >
                    <option value="root">核心命题</option>
                    <option value="insight">策略洞察</option>
                    <option value="zone">空间分区</option>
                    <option value="mechanic">互动机制</option>
                    <option value="viral">传播钩子</option>
                    <option value="material">物料触点</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-zinc-400 mb-1">标签</label>
                  <input
                    value={selectedNode.costTag || ''}
                    onChange={(e) => patchNode(selectedNode.id, { costTag: e.target.value })}
                    placeholder="如：高出片/可复用"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12px] outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => patchNode(selectedNode.id, { adopted: !selectedNode.adopted })}
                className={`w-full py-2 rounded-lg text-[12px] font-medium inline-flex items-center justify-center gap-1.5 border transition-colors ${
                  selectedNode.adopted
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-zinc-100 dark:bg-white/[0.05] border-black/10 text-zinc-500'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                {selectedNode.adopted ? '已采纳入终版（点击暂缓）' : '已暂缓（点击重新采纳）'}
              </button>
            </div>

            {/* Section 2: Node-level AI Refinement */}
            <div className="rounded-xl border border-[#225d4e]/20 bg-[#225d4e]/[0.03] dark:bg-emerald-500/[0.06] p-3.5 space-y-2.5">
              <div className="text-[12px] font-semibold text-[#225d4e] dark:text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                AI 局部精准深化
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={isAgentRunning}
                  onClick={() => handleRefineNode('细化此节点的材质工艺、尺寸预估与灯光布置细节')}
                  className="px-2.5 py-1 rounded-md text-[11.5px] bg-white dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.08] hover:border-[#225d4e]/50 text-zinc-700 dark:text-zinc-200 transition-colors"
                >
                  深化工艺细节
                </button>
                <button
                  type="button"
                  disabled={isAgentRunning}
                  onClick={() =>
                    handleRefineNode(
                      '把该节点方案压低 25% 制作成本，替换为适合巡展复用的模块化工艺'
                    )
                  }
                  className="px-2.5 py-1 rounded-md text-[11.5px] bg-white dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.08] hover:border-[#225d4e]/50 text-zinc-700 dark:text-zinc-200 transition-colors"
                >
                  降本 25%
                </button>
                <button
                  type="button"
                  disabled={isAgentRunning}
                  onClick={() =>
                    handleRefineNode('增强该节点的小红书拍照出片构图与自然打卡分享机制')
                  }
                  className="px-2.5 py-1 rounded-md text-[11.5px] bg-white dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.08] hover:border-[#225d4e]/50 text-zinc-700 dark:text-zinc-200 transition-colors"
                >
                  强化出片传播
                </button>
                <button
                  type="button"
                  disabled={isAgentRunning}
                  onClick={() =>
                    handleRefineNode(
                      '将该节点拆解出 2 个可直接执行的细分子节点（材质工艺 + 打卡转化）',
                      true
                    )
                  }
                  className="px-2.5 py-1 rounded-md text-[11.5px] bg-[#225d4e]/12 hover:bg-[#225d4e]/20 text-[#225d4e] dark:text-emerald-300 font-medium transition-colors"
                >
                  + AI 扩写子节点
                </button>
              </div>
              <div className="flex gap-1.5 pt-0.5">
                <input
                  value={aiInstruction}
                  onChange={(e) => setAiInstruction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRefineNode()
                  }}
                  placeholder="输入针对此节点的调整指令…"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#141518] text-[12px] outline-none focus:border-[#225d4e]"
                />
                <button
                  type="button"
                  disabled={isAgentRunning || !aiInstruction.trim()}
                  onClick={() => handleRefineNode()}
                  className="px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-40 text-white text-[12px] font-medium"
                >
                  {isAgentRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '执行'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
