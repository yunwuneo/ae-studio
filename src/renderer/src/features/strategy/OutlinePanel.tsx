import React from 'react'
import { Copy, Download } from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { ClientProfile, Project } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

interface OutlinePanelProps {
  project: Project
  client?: ClientProfile
}

export const OutlinePanel: React.FC<OutlinePanelProps> = ({ project, client }) => {
  const { exportProject, notify } = useWorkspaceStore()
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
    notify('已复制完整结构化方案大纲，可直接粘贴发给客户对焦', 'success')
  }

  return (
    <div className="h-full overflow-y-auto px-8 py-6 selectable">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[16px] font-semibold text-zinc-900 dark:text-zinc-100">
              方案结构化文字大纲
            </h3>
            <p className="text-[12px] text-zinc-400">
              适合快速复制发微信/飞书/邮件和客户提前对方向，减少做完 60 页 PPT 被推翻的风险
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] hover:bg-zinc-50 text-[12px] text-zinc-700 dark:text-zinc-200"
            >
              <Copy className="w-3.5 h-3.5" />
              一键复制文本
            </button>
            <button
              onClick={() => void exportProject('md')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              导出 .md
            </button>
          </div>
        </div>

        <article className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1C1D22] p-7 space-y-6 text-[13.5px] leading-relaxed">
          <div className="pb-4 border-b border-black/[0.06] dark:border-white/[0.07]">
            <div className="text-[11.5px] font-medium text-[#225d4e] dark:text-emerald-400">
              {client?.name || '客策一体提案'} · {preset.label}
            </div>
            <h1 className="text-[20px] font-bold text-zinc-900 dark:text-zinc-100 mt-1">
              {project.name}
            </h1>
            <div className="text-[12px] text-zinc-500 mt-1.5">
              {project.city} · {project.venueType} ({project.venueAreaSqm}㎡) · 预算 ¥
              {(project.budgetMin / 10000).toFixed(0)}-{(project.budgetMax / 10000).toFixed(0)} 万
            </div>
          </div>

          {project.strategies.map((dir) => (
            <section key={dir.id} className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-[#225d4e]/10 text-[#225d4e] dark:text-emerald-300 text-[11.5px] font-semibold">
                  {dir.label}
                </span>
                <h2 className="text-[16px] font-semibold text-zinc-900 dark:text-zinc-100">
                  {dir.title}
                </h2>
              </div>
              <p className="text-zinc-600 dark:text-zinc-300">
                <strong className="text-zinc-900 dark:text-zinc-100">核心口号：</strong>
                {dir.slogan}
              </p>
              <p className="text-zinc-600 dark:text-zinc-300">
                <strong className="text-zinc-900 dark:text-zinc-100">Big Idea：</strong>
                {dir.bigIdea}
              </p>
              <p className="text-zinc-600 dark:text-zinc-300">
                <strong className="text-zinc-900 dark:text-zinc-100">视觉与材质：</strong>
                {dir.visualDirection}
              </p>
              <div className="pl-3 border-l-2 border-[#225d4e]/30 space-y-1 text-[12.5px] text-zinc-600 dark:text-zinc-300">
                {dir.spatialZones.map((z) => (
                  <div key={z.id}>
                    <strong>
                      {z.name} ({z.areaRatio})：
                    </strong>
                    {z.purpose}（工艺：{z.craftHint}）
                  </div>
                ))}
              </div>
            </section>
          ))}
        </article>
      </div>
    </div>
  )
}
