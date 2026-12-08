import React, { useEffect, useMemo, useState } from 'react'
import {
  Bookmark,
  Briefcase,
  Building2,
  Download,
  Plus,
  Search,
  Settings,
  Sparkles
} from 'lucide-react'
import { useWorkspaceStore } from '../store/useWorkspaceStore'

interface CommandItem {
  id: string
  group: string
  label: string
  hint?: string
  icon: React.ReactNode
  action: () => void
}

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    projects,
    activeProjectId,
    selectProject,
    setNavSection,
    setNewProjectModalOpen,
    setStrategySubView,
    runAgentTask,
    exportProject
  } = useWorkspaceStore()

  const [query, setQuery] = useState('')
  const [selectedIdx, setSelectedIdx] = useState(0)

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      {
        id: 'cmd-new-project',
        group: '快速操作',
        label: '新建线下活动项目（快闪 / 巡展 / 展会）',
        hint: '⌘N',
        icon: <Plus className="w-3.5 h-3.5" />,
        action: () => setNewProjectModalOpen(true)
      },
      {
        id: 'cmd-projects',
        group: '工作空间',
        label: '打开全部活动项目总览',
        icon: <Briefcase className="w-3.5 h-3.5" />,
        action: () => setNavSection('projects')
      },
      {
        id: 'cmd-clients',
        group: '工作空间',
        label: '打开客户大脑（品牌档案与红线）',
        icon: <Building2 className="w-3.5 h-3.5" />,
        action: () => setNavSection('clients')
      },
      {
        id: 'cmd-library',
        group: '工作空间',
        label: '打开个人灵感与案例库',
        icon: <Bookmark className="w-3.5 h-3.5" />,
        action: () => setNavSection('library')
      },
      {
        id: 'cmd-settings',
        group: '工作空间',
        label: '配置本地 AI Agent（Antigravity / Codex）与模型路由',
        hint: '⌘,',
        icon: <Settings className="w-3.5 h-3.5" />,
        action: () => setNavSection('settings')
      }
    ]

    if (activeProjectId) {
      items.push(
        {
          id: 'cmd-ai-brief',
          group: '当前项目 AI 动作',
          label: 'AI 拆解当前项目 Brief 并生成对齐问答',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          action: () => void runAgentTask({ projectId: activeProjectId, capability: 'brief_decode' })
        },
        {
          id: 'cmd-ai-strategy',
          group: '当前项目 AI 动作',
          label: '启动 Agent 生成多套策略创意、思维导图与 PPT 大纲',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          action: () =>
            void runAgentTask({ projectId: activeProjectId, capability: 'strategy_research' })
        },
        {
          id: 'cmd-mindmap',
          group: '当前项目视图',
          label: '切换到交互式思维导图视图',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          action: () => {
            selectProject(activeProjectId, 'strategy')
            setStrategySubView('mindmap')
          }
        },
        {
          id: 'cmd-export-pptx',
          group: '交付物导出',
          label: '导出当前项目 PPT 提案大纲 (.pptx)',
          icon: <Download className="w-3.5 h-3.5" />,
          action: () => void exportProject('pptx')
        },
        {
          id: 'cmd-export-xlsx',
          group: '交付物导出',
          label: '导出初始报价与物料点位表 (.xlsx)',
          icon: <Download className="w-3.5 h-3.5" />,
          action: () => void exportProject('xlsx')
        }
      )
    }

    for (const p of projects) {
      items.push({
        id: `cmd-proj-${p.id}`,
        group: '切换项目',
        label: p.name,
        hint: p.city,
        icon: <Briefcase className="w-3.5 h-3.5" />,
        action: () => selectProject(p.id)
      })
    }

    return items
  }, [
    activeProjectId,
    exportProject,
    projects,
    runAgentTask,
    selectProject,
    setNavSection,
    setNewProjectModalOpen,
    setStrategySubView
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
    )
  }, [commands, query])

  useEffect(() => {
    setSelectedIdx(0)
  }, [query, commandPaletteOpen])

  useEffect(() => {
    if (!commandPaletteOpen) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setCommandPaletteOpen(false)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(0, i - 1))
      } else if (e.key === 'Enter' && filtered[selectedIdx]) {
        e.preventDefault()
        filtered[selectedIdx].action()
        setCommandPaletteOpen(false)
        setQuery('')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [commandPaletteOpen, filtered, selectedIdx, setCommandPaletteOpen])

  if (!commandPaletteOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/25 backdrop-blur-[2px]"
      onMouseDown={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-[560px] max-w-[90vw] rounded-2xl bg-white/95 dark:bg-[#1E2025]/95 backdrop-blur-xl shadow-2xl border border-black/[0.1] dark:border-white/[0.12] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
          <Search className="w-4 h-4 text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索项目、客户、视图或 AI 快捷指令…"
            className="flex-1 bg-transparent outline-none text-[14px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-zinc-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-[12.5px] text-zinc-400">没有匹配的指令或项目</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => {
                  item.action()
                  setCommandPaletteOpen(false)
                  setQuery('')
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-colors ${
                  idx === selectedIdx
                    ? 'bg-[#225d4e] text-white'
                    : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className={idx === selectedIdx ? 'text-emerald-200' : 'text-zinc-400'}>
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`text-[11px] shrink-0 ml-3 ${
                    idx === selectedIdx ? 'text-emerald-200' : 'text-zinc-400'
                  }`}
                >
                  {item.hint || item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
