import React, { useMemo, useState } from 'react'
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps
} from '@xyflow/react'
import { Plus, Sparkles, Trash2, Check, Loader2 } from 'lucide-react'
import type { MindmapNodeCategory, MindmapNodeItem, Project } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

interface MindmapPanelProps {
  project: Project
}

const CATEGORY_STYLE: Record<
  MindmapNodeCategory,
  { badge: string; label: string; border: string; bg: string }
> = {
  root: {
    badge: 'bg-white/20 text-white',
    label: '核心命题',
    border: 'border-[#225d4e]',
    bg: 'bg-[#225d4e] text-white'
  },
  insight: {
    badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    label: '策略洞察',
    border: 'border-indigo-500/35',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  },
  zone: {
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    label: '空间分区',
    border: 'border-emerald-500/35',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  },
  mechanic: {
    badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    label: '互动机制',
    border: 'border-amber-500/35',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  },
  viral: {
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    label: '传播钩子',
    border: 'border-rose-500/35',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  },
  material: {
    badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    label: '物料触点',
    border: 'border-sky-500/35',
    bg: 'bg-white dark:bg-[#1E2027] text-zinc-900 dark:text-zinc-100'
  }
}

type CustomNodeData = {
  item: MindmapNodeItem
  isSelected: boolean
}

const StrategyMindNode: React.FC<NodeProps<Node<CustomNodeData>>> = ({ data }) => {
  const { item, isSelected } = data
  const style = CATEGORY_STYLE[item.category]
  const isRoot = item.category === 'root'

  return (
    <div
      className={`w-[260px] rounded-xl border px-3.5 py-2.5 shadow-xs transition-all ${style.bg} ${
        isSelected
          ? 'ring-2 ring-[#225d4e] dark:ring-emerald-400 border-[#225d4e]'
          : style.border
      } ${!item.adopted ? 'opacity-45 border-dashed' : ''}`}
    >
      {!isRoot && (
        <Handle
          type="target"
          position={Position.Left}
          className="!w-2 !h-2 !bg-zinc-400 !border-0"
        />
      )}
      <div className="flex items-center justify-between gap-1.5 mb-1">
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${style.badge}`}>
          {style.label}
        </span>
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
      </div>
      <div className="text-[12.5px] font-semibold leading-snug">{item.title}</div>
      {item.detail && (
        <div
          className={`text-[11px] mt-1 leading-relaxed line-clamp-2 ${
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

function computeTreeLayout(items: MindmapNodeItem[]): {
  nodes: Array<Node<CustomNodeData>>
  edges: Edge[]
} {
  if (items.length === 0) return { nodes: [], edges: [] }

  const childrenMap = new Map<string, MindmapNodeItem[]>()
  for (const item of items) {
    const key = item.parentId ?? '__ROOT__'
    const arr = childrenMap.get(key) || []
    arr.push(item)
    childrenMap.set(key, arr)
  }

  const roots = childrenMap.get('__ROOT__') || [items[0]]
  const positions = new Map<string, { x: number; y: number }>()
  const X_GAP = 320
  const Y_GAP = 128
  let leafCursor = 0

  const place = (item: MindmapNodeItem, depth: number): number => {
    const kids = childrenMap.get(item.id) || []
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

  // Fallback for any disconnected items
  for (const item of items) {
    if (!positions.has(item.id)) {
      positions.set(item.id, { x: X_GAP, y: leafCursor * Y_GAP })
      leafCursor += 1
    }
  }

  const edges: Edge[] = items
    .filter((i) => i.parentId)
    .map((i) => ({
      id: `edge-${i.parentId}-${i.id}`,
      source: i.parentId!,
      target: i.id,
      type: 'smoothstep',
      animated: false,
      style: { stroke: '#9ca3af', strokeWidth: 1.5 }
    }))

  return {
    nodes: items.map((item) => ({
      id: item.id,
      type: 'strategyNode',
      position: positions.get(item.id) || { x: 0, y: 0 },
      data: { item, isSelected: false }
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

  const selectedNode =
    project.mindmap.nodes.find((n) => n.id === selectedMindmapNodeId) ||
    project.mindmap.nodes[0] ||
    null

  const { nodes, edges } = useMemo(() => {
    const layout = computeTreeLayout(project.mindmap.nodes)
    return {
      edges: layout.edges,
      nodes: layout.nodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          isSelected: n.id === selectedNode?.id
        }
      }))
    }
  }, [project.mindmap.nodes, selectedNode?.id])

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
      detail: '双击或在右侧面板编辑节点详情，也可直接让 AI 扩写',
      adopted: true
    }
    void updateProject({
      ...project,
      mindmap: { nodes: [...project.mindmap.nodes, child] }
    })
    setSelectedMindmapNodeId(child.id)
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
        <p className="text-[13px]">请先在「多方向对比」中生成或选定一套策略方案，系统将自动构建交互式思维导图。</p>
      </div>
    )
  }

  return (
    <div className="h-full flex overflow-hidden">
      {/* Interactive React Flow Mindmap Canvas */}
      <div className="flex-1 h-full relative bg-[#F7F7F5] dark:bg-[#121316]">
        {/* Top Floating Mindmap Legend + Sync CTA */}
        <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#1C1D22]/90 backdrop-blur-md border border-black/[0.08] dark:border-white/[0.1] shadow-xs text-[11px] text-zinc-600 dark:text-zinc-300">
            <span className="font-semibold text-zinc-800 dark:text-zinc-100">
              已采纳 {project.mindmap.nodes.filter((n) => n.adopted).length}/{project.mindmap.nodes.length} 节点
            </span>
            <span className="text-zinc-300">|</span>
            <span>点击任意节点可在右侧编辑、增删分支或触发 AI 局部深化</span>
          </div>

          <button
            disabled={isAgentRunning}
            onClick={() =>
              void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
            }
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[11.5px] font-medium shadow-sm transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            按当前已采纳导图同步报价与物料
          </button>
        </div>

        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodeClick={(_e, node) => setSelectedMindmapNodeId(node.id)}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.35}
          maxZoom={1.5}
        >
          <Background gap={20} size={1} color="rgba(120,120,128,0.18)" />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            className="!bg-white/80 dark:!bg-[#1C1D22]/80 !border !border-black/10 !rounded-lg"
          />
        </ReactFlow>
      </div>

      {/* Right Node Inspector */}
      {selectedNode && (
        <div className="w-[310px] shrink-0 border-l border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#191A1F] flex flex-col overflow-y-auto p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-100">
              节点详情与 AI 深化
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={handleAddChild}
                title="添加子节点"
                className="p-1.5 rounded-md bg-black/[0.045] dark:bg-white/[0.07] hover:bg-[#225d4e]/15 text-zinc-700 dark:text-zinc-200"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {selectedNode.parentId !== null && (
                <button
                  onClick={handleDeleteNode}
                  title="删除当前节点"
                  className="p-1.5 rounded-md hover:bg-red-500/10 text-zinc-400 hover:text-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">节点类别</label>
              <select
                value={selectedNode.category}
                onChange={(e) =>
                  patchNode(selectedNode.id, { category: e.target.value as MindmapNodeCategory })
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
              <label className="block text-[11px] text-zinc-400 mb-1">节点标题</label>
              <input
                value={selectedNode.title}
                onChange={(e) => patchNode(selectedNode.id, { title: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12.5px] font-medium outline-none focus:border-[#225d4e]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">详细内容与工艺/玩法说明</label>
              <textarea
                rows={5}
                value={selectedNode.detail}
                onChange={(e) => patchNode(selectedNode.id, { detail: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12px] leading-relaxed outline-none focus:border-[#225d4e] selectable"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">成本/属性标签</label>
                <input
                  value={selectedNode.costTag || ''}
                  onChange={(e) => patchNode(selectedNode.id, { costTag: e.target.value })}
                  placeholder="例如：高出片/可复用"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[11.5px] outline-none"
                />
              </div>
              <div className="flex flex-col justify-end">
                <button
                  onClick={() => patchNode(selectedNode.id, { adopted: !selectedNode.adopted })}
                  className={`w-full py-1.5 rounded-lg text-[11.5px] font-medium inline-flex items-center justify-center gap-1 border transition-colors ${
                    selectedNode.adopted
                      ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-zinc-100 dark:bg-white/[0.05] border-black/10 text-zinc-500'
                  }`}
                >
                  <Check className="w-3 h-3" />
                  {selectedNode.adopted ? '已采纳入终版' : '暂缓/搁置'}
                </button>
              </div>
            </div>
          </div>

          {/* Node-level AI Refinement */}
          <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
            <div className="text-[11.5px] font-semibold text-[#225d4e] dark:text-emerald-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              AI 局部精准深化
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                disabled={isAgentRunning}
                onClick={() => handleRefineNode('细化此节点的材质工艺、尺寸预估与灯光布置细节')}
                className="px-2 py-1 rounded-md text-[11px] bg-black/[0.045] dark:bg-white/[0.07] hover:bg-[#225d4e]/12 text-zinc-700 dark:text-zinc-200"
              >
                深化工艺细节
              </button>
              <button
                disabled={isAgentRunning}
                onClick={() => handleRefineNode('把该节点方案压低 25% 制作成本，替换为适合巡展复用的模块化工艺')}
                className="px-2 py-1 rounded-md text-[11px] bg-black/[0.045] dark:bg-white/[0.07] hover:bg-[#225d4e]/12 text-zinc-700 dark:text-zinc-200"
              >
                降本 25% 替换
              </button>
              <button
                disabled={isAgentRunning}
                onClick={() => handleRefineNode('增强该节点的小红书拍照出片构图与自然打卡分享机制')}
                className="px-2 py-1 rounded-md text-[11px] bg-black/[0.045] dark:bg-white/[0.07] hover:bg-[#225d4e]/12 text-zinc-700 dark:text-zinc-200"
              >
                强化出片传播
              </button>
              <button
                disabled={isAgentRunning}
                onClick={() =>
                  handleRefineNode('将该节点拆解出 2 个可直接执行的细分子节点（材质工艺 + 打卡转化）', true)
                }
                className="px-2 py-1 rounded-md text-[11px] bg-[#225d4e]/10 hover:bg-[#225d4e]/18 text-[#225d4e] dark:text-emerald-300 font-medium"
              >
                + AI 扩写子节点
              </button>
            </div>
            <div className="flex gap-1.5">
              <input
                value={aiInstruction}
                onChange={(e) => setAiInstruction(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRefineNode()
                }}
                placeholder="输入针对此节点的调整指令…"
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12px] outline-none focus:border-[#225d4e]"
              />
              <button
                disabled={isAgentRunning || !aiInstruction.trim()}
                onClick={() => handleRefineNode()}
                className="px-2.5 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-40 text-white text-[12px]"
              >
                {isAgentRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '执行'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
