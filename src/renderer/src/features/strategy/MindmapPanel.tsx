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
    dot: 'bg-zinc-500',
    label: '策略洞察',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#17181B] text-zinc-900 dark:text-zinc-100'
  },
  zone: {
    dot: 'bg-[#225d4e] dark:bg-emerald-400',
    label: '空间分区',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#17181B] text-zinc-900 dark:text-zinc-100'
  },
  mechanic: {
    dot: 'bg-amber-500',
    label: '互动机制',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#17181B] text-zinc-900 dark:text-zinc-100'
  },
  viral: {
    dot: 'bg-rose-500',
    label: '传播钩子',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#17181B] text-zinc-900 dark:text-zinc-100'
  },
  material: {
    dot: 'bg-zinc-400',
    label: '物料触点',
    border: 'border-black/[0.09] dark:border-white/[0.11]',
    bg: 'bg-white dark:bg-[#17181B] text-zinc-900 dark:text-zinc-100'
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
      className={`w-[260px] rounded-xl border px-3.5 py-2.5 transition-all duration-150 ease-out hover:-translate-y-[1.5px] ${style.bg} ${
        isSelected
          ? 'ring-2 ring-[#225d4e]/30 dark:ring-emerald-400/35 border-[#225d4e] dark:border-emerald-400 shadow-[0_4px_14px_rgba(34,93,78,0.12)]'
          : `${style.border} hover:border-[#225d4e]/55 hover:shadow-[0_3px_10px_rgba(0,0,0,0.05)]`
      } ${!item.adopted ? 'opacity-45 border-dashed' : ''}`}
    >
      {!isRoot && (
        <Handle
          type="target"
          position={Position.Left}
          className="!w-1.5 !h-1.5 !bg-zinc-400 !border-0"
        />
      )}

      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] opacity-75">
          <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
          <span>{style.label}</span>
        </span>

        <div className="flex items-center gap-1">
          {item.costTag && (
            <span
              className={`text-[10px] px-1.5 py-px rounded ${
                isRoot
                  ? 'bg-white/15 text-emerald-100'
                  : 'bg-black/[0.045] dark:bg-white/[0.08] text-zinc-500 dark:text-zinc-300'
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
              className="nodrag inline-flex items-center gap-0.5 px-1 py-px rounded text-[10px] font-mono tabular-nums bg-black/[0.05] dark:bg-white/[0.09] text-zinc-500 dark:text-zinc-300 hover:text-[#225d4e]"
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

      <div className="text-[13px] font-medium leading-snug">{item.title}</div>
      {item.detail && (
        <div
          className={`text-[11.5px] mt-1 leading-relaxed line-clamp-2 ${
            isRoot ? 'text-emerald-100/85' : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          {item.detail}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!w-1.5 !h-1.5 !bg-zinc-400 !border-0"
      />
    </div>
  )
}

const nodeTypes = { strategyNode: StrategyMindNode }

function computeTreeLayout(
  allItems: MindmapNodeItem[],
  collapsedIds: Set<string>,
  selectedId: string | null,
  isRefiningSelectedNode: boolean,
  onToggleCollapse: (id: string) => void
): { nodes: Array<Node<CustomNodeData>>; edges: Edge[] } {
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
    for (const kid of childrenMap.get(item.id) || []) collectVisible(kid)
  }
  for (const r of roots) collectVisible(r)

  const positions = new Map<string, { x: number; y: number }>()
  const X_GAP = 320
  const Y_GAP = 120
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

  for (const r of roots) place(r, 0)

  const visibleIdSet = new Set(visibleItems.map((i) => i.id))
  const edges: Edge[] = visibleItems
    .filter((i) => i.parentId && visibleIdSet.has(i.parentId))
    .map((i) => {
      const touchesSelected =
        Boolean(selectedId) && (i.id === selectedId || i.parentId === selectedId)
      return {
        id: `edge-${i.parentId}-${i.id}`,
        source: i.parentId!,
        target: i.id,
        type: 'smoothstep',
        className: touchesSelected && isRefiningSelectedNode ? 'ae-edge-active' : undefined,
        style: touchesSelected
          ? { stroke: 'var(--ae-edge-selected)', strokeWidth: 1.75 }
          : { stroke: '#a1a1aa', strokeWidth: 1.25 }
      }
    })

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
    isAgentRunning,
    activeRunMeta
  } = useWorkspaceStore()

  const [aiInstruction, setAiInstruction] = useState('')
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set())
  const [refiningTarget, setRefiningTarget] = useState<{
    projectId: string
    nodeId: string
  } | null>(null)
  const flowInstanceRef = useRef<ReactFlowInstance<Node<CustomNodeData>, Edge> | null>(null)

  useEffect(() => {
    setCollapsedIds(new Set())
    setInspectorOpen(false)
    setRefiningTarget(null)
  }, [project.id])

  useEffect(() => {
    if (!isAgentRunning) setRefiningTarget(null)
  }, [isAgentRunning])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      flowInstanceRef.current?.fitView({ padding: 0.22, duration: 200 })
    }, 30)
    return () => window.clearTimeout(timer)
  }, [collapsedIds, project.id])

  const selectedNode =
    project.mindmap.nodes.find((n) => n.id === selectedMindmapNodeId) ||
    project.mindmap.nodes[0] ||
    null

  const isRefiningSelectedNode = Boolean(
    isAgentRunning &&
      activeRunMeta?.projectId === project.id &&
      activeRunMeta?.capability === 'creative_refine' &&
      selectedNode?.id &&
      refiningTarget?.projectId === project.id &&
      refiningTarget?.nodeId === selectedNode.id
  )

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

  const { nodes, edges } = useMemo(
    () =>
      computeTreeLayout(
        project.mindmap.nodes,
        collapsedIds,
        selectedNode?.id ?? null,
        isRefiningSelectedNode,
        toggleCollapseNode
      ),
    [project.mindmap.nodes, collapsedIds, selectedNode?.id, isRefiningSelectedNode]
  )

  const patchNode = (nodeId: string, patch: Partial<MindmapNodeItem>): void => {
    void updateProject({
      ...project,
      mindmap: {
        nodes: project.mindmap.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n))
      }
    })
  }

  const handleAddChild = (): void => {
    if (!selectedNode) return
    const child: MindmapNodeItem = {
      id: `node-custom-${Date.now()}`,
      parentId: selectedNode.id,
      category: selectedNode.category === 'root' ? 'zone' : selectedNode.category,
      title: '新分支节点',
      detail: '',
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
    void updateProject({ ...project, mindmap: { nodes: nextNodes } })
    setSelectedMindmapNodeId(nextNodes[0]?.id ?? null)
  }

  const handleRefineNode = (customPrompt?: string, expandChildren?: boolean): void => {
    if (!selectedNode || isAgentRunning) return
    const text = (customPrompt ?? aiInstruction).trim()
    if (!text) return
    if (!customPrompt) setAiInstruction('')
    const targetId = selectedNode.id
    const targetProjectId = project.id
    setRefiningTarget({ projectId: targetProjectId, nodeId: targetId })
    void runAgentTask({
      projectId: targetProjectId,
      capability: 'creative_refine',
      targetNodeId: targetId,
      instruction: text,
      expandChildren
    }).finally(() => {
      setRefiningTarget((cur) =>
        cur && cur.projectId === targetProjectId && cur.nodeId === targetId ? null : cur
      )
    })
  }

  if (project.mindmap.nodes.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-[13px] text-zinc-500 dark:text-zinc-400">
        先生成策略方向后自动构建思维导图
      </div>
    )
  }

  const adoptedCount = project.mindmap.nodes.filter((n) => n.adopted).length

  return (
    <div className="h-full flex overflow-hidden">
      <div className="flex-1 h-full relative bg-[#F7F7F5] dark:bg-[#111214]">
        <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/95 dark:bg-[#17181B]/95 border border-black/[0.08] dark:border-white/[0.1] text-[11.5px] text-zinc-600 dark:text-zinc-300 tabular-nums">
            <span>
              已采纳 {adoptedCount}/{project.mindmap.nodes.length}
            </span>
            {collapsibleBranchIds.length > 0 && (
              <>
                <span className="h-3 w-px bg-black/[0.1] dark:bg-white/[0.12]" />
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedIds(allBranchesCollapsed ? new Set() : new Set(collapsibleBranchIds))
                  }
                  className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  {allBranchesCollapsed ? (
                    <>
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                      展开
                    </>
                  ) : (
                    <>
                      <ChevronsDownUp className="w-3.5 h-3.5" />
                      收起分支
                    </>
                  )}
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleAddChild}
            disabled={!selectedNode}
            className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/95 dark:bg-[#17181B]/95 border border-black/[0.08] dark:border-white/[0.1] hover:border-[#225d4e]/60 text-[11.5px] text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            子节点
          </button>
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
          onPaneClick={() => setInspectorOpen(false)}
          fitView
          fitViewOptions={{ padding: 0.22 }}
          minZoom={0.35}
          maxZoom={1.5}
        >
          <Background gap={22} size={1} color="rgba(120,120,128,0.14)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {/* Progressive Disclosure: Smooth Sliding Node Inspector */}
      <div
        aria-hidden={!(inspectorOpen && selectedNode)}
        inert={!(inspectorOpen && selectedNode)}
        style={{
          transition: 'width 230ms var(--ease-spring), opacity 180ms ease'
        }}
        className={`shrink-0 h-full overflow-hidden ${
          inspectorOpen && selectedNode
            ? 'w-[320px] opacity-100'
            : 'w-0 opacity-0 pointer-events-none'
        }`}
      >
        {selectedNode && (
          <aside className="w-[320px] h-full border-l border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#17181B] flex flex-col overflow-hidden">
          <div className="h-11 px-4 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
              节点详情
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handleAddChild}
                title="添加子节点"
                className="p-1.5 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-zinc-500"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {selectedNode.parentId !== null && (
                <button
                  type="button"
                  onClick={handleDeleteNode}
                  title="删除节点"
                  className="p-1.5 rounded-md hover:bg-rose-500/10 text-zinc-500 dark:text-zinc-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                title="关闭"
                className="p-1.5 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-zinc-500 dark:text-zinc-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            <div className="space-y-3 text-[12.5px]">
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">标题</span>
                <input
                  value={selectedNode.title}
                  onChange={(e) => patchNode(selectedNode.id, { title: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">工艺与玩法说明</span>
                <textarea
                  rows={4}
                  value={selectedNode.detail}
                  onChange={(e) => patchNode(selectedNode.id, { detail: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] leading-relaxed outline-none focus:border-[#225d4e] selectable"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">类别</span>
                  <select
                    value={selectedNode.category}
                    onChange={(e) =>
                      patchNode(selectedNode.id, {
                        category: e.target.value as MindmapNodeCategory
                      })
                    }
                    disabled={selectedNode.parentId === null}
                    className="w-full px-2 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] outline-none"
                  >
                    <option value="root">核心命题</option>
                    <option value="insight">策略洞察</option>
                    <option value="zone">空间分区</option>
                    <option value="mechanic">互动机制</option>
                    <option value="viral">传播钩子</option>
                    <option value="material">物料触点</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">标签</span>
                  <input
                    value={selectedNode.costTag || ''}
                    onChange={(e) => patchNode(selectedNode.id, { costTag: e.target.value })}
                    placeholder="可控 / 降本"
                    className="w-full px-2 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] outline-none"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => patchNode(selectedNode.id, { adopted: !selectedNode.adopted })}
                className={`w-full py-1.5 rounded-lg text-[12px] font-medium inline-flex items-center justify-center gap-1.5 border transition-colors ${
                  selectedNode.adopted
                    ? 'border-[#225d4e]/35 text-[#225d4e] dark:text-emerald-300 bg-[#225d4e]/[0.06]'
                    : 'border-black/[0.1] dark:border-white/[0.12] text-zinc-500'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                {selectedNode.adopted ? '已采纳入终版' : '已暂缓'}
              </button>
            </div>

            <div className="pt-4 border-t border-black/[0.07] dark:border-white/[0.08] space-y-2.5">
              <div className="text-[12px] font-medium text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400" />
                AI 局部深化
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={isAgentRunning}
                  onClick={() => handleRefineNode('细化此节点的材质工艺、尺寸与灯光细节')}
                  className="px-2 py-1 rounded-md text-[11.5px] border border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50"
                >
                  深化工艺
                </button>
                <button
                  type="button"
                  disabled={isAgentRunning}
                  onClick={() => handleRefineNode('压低 25% 制作成本，替换模块化复用工艺')}
                  className="px-2 py-1 rounded-md text-[11.5px] border border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50"
                >
                  降本 25%
                </button>
                <button
                  type="button"
                  disabled={isAgentRunning}
                  onClick={() => handleRefineNode('拆解 2 个可执行细分子节点', true)}
                  className="px-2 py-1 rounded-md text-[11.5px] border border-[#225d4e]/35 text-[#225d4e] dark:text-emerald-300 hover:bg-[#225d4e]/10"
                >
                  + 扩写子节点
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  value={aiInstruction}
                  onChange={(e) => setAiInstruction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRefineNode()
                  }}
                  placeholder="输入微调要求…"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] outline-none focus:border-[#225d4e]"
                />
                <button
                  type="button"
                  disabled={isAgentRunning || !aiInstruction.trim()}
                  onClick={() => handleRefineNode()}
                  className="ae-press px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] hover:border-[#225d4e] text-[12px] text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
                >
                  {refiningTarget ? '执行中…' : '执行'}
                </button>
              </div>
            </div>
          </div>
          </aside>
        )}
      </div>
    </div>
  )
}
