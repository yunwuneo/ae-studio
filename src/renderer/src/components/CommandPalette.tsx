import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Bookmark,
  Briefcase,
  Building2,
  Compass,
  CornerDownLeft,
  Download,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Sparkles
} from 'lucide-react'
import { useWorkspaceStore } from '../store/useWorkspaceStore'
import { useFocusTrap } from './ui/motion'
import { shortcut } from './ui/shortcut'
import { usePresence } from './ui/usePresence'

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
    platform,
    commandPaletteOpen,
    setCommandPaletteOpen,
    projects,
    clients,
    activeProjectId,
    selectProject,
    openClient,
    setNavSection,
    setNewProjectModalOpen,
    setStrategySubView,
    startNewAgentThread,
    reopenOnboarding,
    runAgentTask,
    exportProject
  } = useWorkspaceStore()

  const { mounted, visible } = usePresence(commandPaletteOpen, 160)
  const [query, setQuery] = useState('')
  const [selectedIdx, setSelectedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useFocusTrap(panelRef, commandPaletteOpen)

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      {
        id: 'cmd-agent-home',
        group: '工作空间',
        label: '返回 Agent 对话',
        hint: shortcut(platform, '0'),
        icon: <MessageSquare className="w-3.5 h-3.5" />,
        action: () => setNavSection('agent')
      },
      {
        id: 'cmd-agent-new',
        group: '快速操作',
        label: '开启新的 Agent 对话',
        icon: <Plus className="w-3.5 h-3.5" />,
        action: () => startNewAgentThread()
      },
      {
        id: 'cmd-new-project',
        group: '快速操作',
        label: '新建活动项目',
        hint: shortcut(platform, 'N'),
        icon: <Plus className="w-3.5 h-3.5" />,
        action: () => setNewProjectModalOpen(true)
      },
      {
        id: 'cmd-projects',
        group: '工作空间',
        label: '打开全部项目',
        icon: <Briefcase className="w-3.5 h-3.5" />,
        action: () => setNavSection('projects')
      },
      {
        id: 'cmd-clients',
        group: '工作空间',
        label: '打开客户大脑',
        icon: <Building2 className="w-3.5 h-3.5" />,
        action: () => setNavSection('clients')
      },
      {
        id: 'cmd-library',
        group: '工作空间',
        label: '打开灵感资产库',
        icon: <Bookmark className="w-3.5 h-3.5" />,
        action: () => setNavSection('library')
      },
      {
        id: 'cmd-settings',
        group: '工作空间',
        label: 'AI 路由与设置',
        hint: shortcut(platform, ','),
        icon: <Settings className="w-3.5 h-3.5" />,
        action: () => setNavSection('settings')
      },
      {
        id: 'cmd-onboarding',
        group: '工作空间',
        label: '重新打开新手引导',
        icon: <Compass className="w-3.5 h-3.5" />,
        action: () => reopenOnboarding()
      }
    ]

    if (activeProjectId) {
      items.push(
        {
          id: 'cmd-ai-brief',
          group: '当前项目',
          label: 'AI 拆解 Brief 并生成对齐追问',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          action: () => void runAgentTask({ projectId: activeProjectId, capability: 'brief_decode' })
        },
        {
          id: 'cmd-ai-strategy',
          group: '当前项目',
          label: '生成多套策略创意与 PPT 大纲',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          action: () =>
            void runAgentTask({ projectId: activeProjectId, capability: 'strategy_research' })
        },
        {
          id: 'cmd-mindmap',
          group: '当前项目',
          label: '切换到思维导图',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          action: () => {
            selectProject(activeProjectId, 'strategy')
            setStrategySubView('mindmap')
          }
        },
        {
          id: 'cmd-export-pptx',
          group: '导出',
          label: '导出 PPT 提案 (.pptx)',
          icon: <Download className="w-3.5 h-3.5" />,
          action: () => void exportProject('pptx')
        },
        {
          id: 'cmd-export-xlsx',
          group: '导出',
          label: '导出报价与物料表 (.xlsx)',
          icon: <Download className="w-3.5 h-3.5" />,
          action: () => void exportProject('xlsx')
        }
      )
    }

    for (const p of projects) {
      items.push({
        id: `cmd-proj-${p.id}`,
        group: '项目',
        label: p.name,
        hint: p.city,
        icon: <Briefcase className="w-3.5 h-3.5" />,
        action: () => selectProject(p.id)
      })
    }

    for (const c of clients) {
      items.push({
        id: `cmd-client-${c.id}`,
        group: '客户大脑',
        label: c.name,
        hint: c.industry,
        icon: <Building2 className="w-3.5 h-3.5" />,
        action: () => openClient(c.id)
      })
    }

    return items
  }, [
    activeProjectId,
    clients,
    exportProject,
    openClient,
    platform,
    projects,
    reopenOnboarding,
    runAgentTask,
    selectProject,
    setNavSection,
    setNewProjectModalOpen,
    setStrategySubView,
    startNewAgentThread
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.hint?.toLowerCase().includes(q) ?? false)
    )
  }, [commands, query])

  const grouped = useMemo(() => {
    const groups: Array<{ name: string; items: Array<{ item: CommandItem; flatIdx: number }> }> = []
    const map = new Map<string, Array<{ item: CommandItem; flatIdx: number }>>()
    filtered.forEach((item, flatIdx) => {
      let arr = map.get(item.group)
      if (!arr) {
        arr = []
        map.set(item.group, arr)
        groups.push({ name: item.group, items: arr })
      }
      arr.push({ item, flatIdx })
    })
    return groups
  }, [filtered])

  useEffect(() => {
    setSelectedIdx(0)
    if (commandPaletteOpen) {
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [query, commandPaletteOpen])

  useEffect(() => {
    if (!commandPaletteOpen) return
    const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${selectedIdx}"]`)
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [selectedIdx, commandPaletteOpen])

  useEffect(() => {
    if (!commandPaletteOpen) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.isComposing || e.defaultPrevented) return
      if (
        document.querySelector('[data-library-overlay]') ||
        document.querySelector('[data-model-switcher]') ||
        document.querySelector('[data-overflow-menu]')
      ) {
        return
      }
      const overlayEl = overlayRef.current
      if (overlayEl) {
        const overlays = Array.from(document.querySelectorAll('[data-modal-overlay]'))
        const myIdx = overlays.indexOf(overlayEl)
        if (myIdx !== -1 && myIdx < overlays.length - 1) return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        setCommandPaletteOpen(false)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(0, Math.min(filtered.length - 1, i + 1)))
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

  if (!mounted) return null

  return createPortal(
    <div
      ref={overlayRef}
      data-modal-overlay={commandPaletteOpen ? '' : undefined}
      style={{
        transition: visible ? 'opacity 200ms ease-out' : 'opacity 150ms ease-in'
      }}
      className={`fixed inset-0 z-[55] flex items-start justify-center pt-[13vh] px-4 bg-black/[0.14] dark:bg-black/[0.40] ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      onMouseDown={() => setCommandPaletteOpen(false)}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="命令面板"
        style={{
          borderRadius: '16px',
          transition: visible
            ? 'transform 280ms var(--ease-sheet), opacity 160ms ease-out'
            : 'transform 150ms var(--ease-exit), opacity 140ms ease-in'
        }}
        className={`ae-sheet w-[560px] max-w-[92vw] overflow-hidden text-zinc-900 dark:text-zinc-100 outline-none ${
          visible
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 -translate-y-1.5 scale-[0.975]'
        }`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-[52px] items-center gap-3 px-4">
          <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 shrink-0" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索项目、客户、视图或指令…"
            className="flex-1 bg-transparent outline-none text-[15px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
          />
          <kbd className="text-[10.5px] font-mono px-1.5 py-[3px] rounded-[5px] bg-black/[0.05] dark:bg-white/[0.08] text-zinc-400 dark:text-zinc-500 shrink-0">
            ESC
          </kbd>
        </div>

        {filtered.length > 0 && (
          <div className="mx-3 h-px bg-[var(--ae-sheet-hairline)]" />
        )}

        <div ref={listRef} className="max-h-[360px] overflow-y-auto overscroll-contain p-1.5 space-y-2">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-[12.5px] text-zinc-500 dark:text-zinc-400">
              未找到与「{query}」匹配的指令或记录
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.name} className="space-y-0.5">
                <div className="px-2.5 pt-1 pb-0.5 text-[10.5px] font-medium text-zinc-400 dark:text-zinc-500">
                  {group.name}
                </div>
                {group.items.map(({ item, flatIdx }) => {
                  const selected = flatIdx === selectedIdx
                  return (
                    <button
                      key={item.id}
                      data-cmd-idx={flatIdx}
                      type="button"
                      onMouseEnter={() => setSelectedIdx(flatIdx)}
                      onClick={() => {
                        item.action()
                        setCommandPaletteOpen(false)
                        setQuery('')
                      }}
                      className={`ae-press w-full flex items-center justify-between px-2.5 py-2 rounded-[9px] text-[13px] ${
                        selected
                          ? 'bg-black/[0.055] dark:bg-white/[0.08] text-zinc-900 dark:text-zinc-50'
                          : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`shrink-0 transition-colors duration-150 ${
                            selected
                              ? 'text-[var(--ae-meter-fill)]'
                              : 'text-zinc-400 dark:text-zinc-500'
                          }`}
                        >
                          {item.icon}
                        </span>
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      <span className="text-[11px] font-mono tabular-nums shrink-0 ml-3 inline-flex items-center gap-1.5 text-zinc-400 dark:text-zinc-500">
                        {item.hint && <span>{item.hint}</span>}
                        {selected && <CornerDownLeft className="w-3 h-3 opacity-80" />}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        {/* Quiet keyboard legend footer */}
        <div className="px-4 pb-2.5 pt-1 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
          <div className="flex items-center gap-3">
            <span>↑↓ 选择</span>
            <span>↵ 执行</span>
            <span>ESC 关闭</span>
          </div>
          <span>{filtered.length} 项</span>
        </div>
      </div>
    </div>,
    document.body
  )
}
