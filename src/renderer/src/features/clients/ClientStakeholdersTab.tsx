import React from 'react'
import { AlertTriangle } from 'lucide-react'
import type { ClientProfile, StakeholderProfile } from '@shared/types'
import { CLIENT_DIVIDER } from './clientConstants'
import { ClientBulletListEditor } from './ClientChipEditor'
import { StakeholderLadder } from './StakeholderLadder'

interface Props {
  draft: ClientProfile
  onUpdate: (
    updater: Partial<ClientProfile> | ((prev: ClientProfile) => ClientProfile),
    immediate?: boolean
  ) => void
  autoEditStakeholderId?: string | null
  onAutoEditHandled?: () => void
}

export const ClientStakeholdersTab: React.FC<Props> = ({
  draft,
  onUpdate,
  autoEditStakeholderId,
  onAutoEditHandled
}) => {
  const patchStakeholder = (
    id: string,
    patch: Partial<StakeholderProfile>,
    immediate = false
  ): void => {
    onUpdate(
      (prev) => ({
        ...prev,
        stakeholders: prev.stakeholders.map((s) => (s.id === id ? { ...s, ...patch } : s))
      }),
      immediate
    )
  }

  const deleteStakeholder = (id: string): void => {
    onUpdate(
      (prev) => ({
        ...prev,
        stakeholders: prev.stakeholders.filter((s) => s.id !== id)
      }),
      true
    )
  }

  return (
    <div className="max-w-[1080px] mx-auto px-6 py-7 space-y-9">
      {/* Section 1: 4-Column Stakeholder Decision Ladder */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
            决策链图谱 ({draft.stakeholders.length})
          </h3>
          {draft.stakeholders.length > 0 && (
            <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
              拖动名牌跨列调整决策权 · 点击详编全部字段
            </span>
          )}
        </div>

        <StakeholderLadder
          stakeholders={draft.stakeholders}
          onPatch={patchStakeholder}
          onDelete={deleteStakeholder}
          autoEditId={autoEditStakeholderId}
          onAutoEditHandled={onAutoEditHandled}
        />
      </section>

      {/* Section 2: Brand Absolute Redlines (Numbered Hairline Rows with Amber Left Bar) */}
      <section className={`pt-7 border-t ${CLIENT_DIVIDER} space-y-3.5`}>
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
            品牌绝对红线 ({draft.redlines.length})
          </h3>
        </div>

        <ClientBulletListEditor
          values={draft.redlines}
          onChange={(redlines) => onUpdate({ redlines }, true)}
          placeholder="输入一条绝对红线或历史踩坑约束（如：禁用亮面塑料感材质）按回车添加…"
          addLabel="添加红线"
          accent="amber"
          numbered
        />
      </section>
    </div>
  )
}
