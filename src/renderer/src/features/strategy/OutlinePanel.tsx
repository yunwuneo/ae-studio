import React, { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { ClientProfile, Project } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

interface OutlinePanelProps {
  project: Project
  client?: ClientProfile
}

export const OutlinePanel: React.FC<OutlinePanelProps> = ({ project, client }) => {
  const { notify } = useWorkspaceStore()
  const [copied, setCopied] = useState(false)
  const preset = EVENT_DOMAIN_PRESETS[project.eventType]

  const buildText = (): string => {
    const lines: string[] = [
      `# ${project.name}`,
      `客户：${client?.name || '未绑定'} | 场景：${preset.label} | 城市：${project.city} (${project.venueAreaSqm}㎡)`,
      `预算区间：¥${project.budgetMin.toLocaleString()} ~ ¥${project.budgetMax.toLocaleString()}`,
      ''
    ]
    for (const d of project.strategies) {
      lines.push(`## ${d.label}：${d.title}${d.isPrimary ? ' [主推]' : ''}`)
      lines.push(`- Slogan：${d.slogan}`)
      lines.push(`- 核心洞察：${d.insight}`)
      lines.push(`- Big Idea：${d.bigIdea}`)
      lines.push(`- 视觉定调：${d.visualDirection}`)
      lines.push('- 空间分区：')
      for (const z of d.spatialZones) {
        lines.push(`  - ${z.name} (${z.areaRatio})：${z.purpose}（工艺：${z.craftHint}）`)
      }
      lines.push('- 互动与传播：')
      for (const m of [...d.interactionMechanics, ...d.viralHooks]) {
        lines.push(`  - ${m}`)
      }
      lines.push('')
    }
    return lines.join('\n')
  }

  const handleCopy = async (): Promise<void> => {
    await navigator.clipboard.writeText(buildText())
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
    notify('已复制方案大纲', 'success')
  }

  return (
    <div className="h-full overflow-y-auto px-6 py-6 bg-[#F7F7F5] dark:bg-[#111214] selectable">
      <div className="max-w-[820px] mx-auto space-y-6">
        <div className="pb-4 border-b border-black/[0.07] dark:border-white/[0.08] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11.5px] text-zinc-400">
              {client?.name || '提案大纲'} · {preset.shortLabel}
            </div>
            <h1 className="text-[19px] font-semibold text-zinc-900 dark:text-zinc-50">
              {project.name}
            </h1>
            <div className="text-[12px] text-zinc-500 tabular-nums">
              {project.city} · {project.venueAreaSqm}㎡ · ¥{(project.budgetMin / 10000).toFixed(0)}–
              {(project.budgetMax / 10000).toFixed(0)}万
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="ae-press ae-btn-secondary h-7 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/50 text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400 ae-check-pop" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? '已复制' : '复制全文'}</span>
          </button>
        </div>

        <div className="divide-y divide-black/[0.07] dark:divide-white/[0.08] text-[13.5px] leading-relaxed">
          {project.strategies.map((dir) => (
            <section key={dir.id} className="py-5 first:pt-0 space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[11.5px] font-medium text-[#225d4e] dark:text-emerald-300">
                  {dir.isPrimary ? '主推' : dir.label}
                </span>
                <h2 className="text-[15.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                  {dir.title}
                </h2>
              </div>
              <p className="text-zinc-600 dark:text-zinc-300">
                <strong className="text-zinc-900 dark:text-zinc-100">Slogan：</strong>
                {dir.slogan}
              </p>
              <p className="text-zinc-600 dark:text-zinc-300">
                <strong className="text-zinc-900 dark:text-zinc-100">Big Idea：</strong>
                {dir.bigIdea}
              </p>
              <p className="text-zinc-600 dark:text-zinc-300">
                <strong className="text-zinc-900 dark:text-zinc-100">视觉定调：</strong>
                {dir.visualDirection}
              </p>
              <div className="pl-3 border-l border-black/[0.1] dark:border-white/[0.12] space-y-1 text-[12.5px] text-zinc-600 dark:text-zinc-300">
                {dir.spatialZones.map((z) => (
                  <div key={z.id}>
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {z.name} ({z.areaRatio})：
                    </span>
                    {z.purpose}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
