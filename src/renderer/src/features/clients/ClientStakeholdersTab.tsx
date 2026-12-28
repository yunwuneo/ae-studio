import React from 'react'
import { AlertTriangle, Plus, Trash2, User } from 'lucide-react'
import type { ClientProfile, StakeholderDecisionPower, StakeholderProfile } from '@shared/types'
import {
  CLIENT_BTN_SECONDARY,
  CLIENT_DIVIDER,
  CLIENT_INPUT,
  DECISION_POWER_META
} from './clientConstants'
import { ClientBulletListEditor } from './ClientChipEditor'

interface Props {
  draft: ClientProfile
  onUpdate: (
    updater: Partial<ClientProfile> | ((prev: ClientProfile) => ClientProfile),
    immediate?: boolean
  ) => void
  onAddStakeholder: () => void
}

export const ClientStakeholdersTab: React.FC<Props> = ({
  draft,
  onUpdate,
  onAddStakeholder
}) => {
  const patchStakeholder = (idx: number, patch: Partial<StakeholderProfile>, immediate = false) => {
    const next = [...draft.stakeholders]
    next[idx] = { ...next[idx], ...patch }
    onUpdate({ stakeholders: next }, immediate)
  }

  return (
    <div className="max-w-[1040px] mx-auto px-6 py-7 space-y-9">
      {/* Section 1: Stakeholders Matrix */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
            关键决策人与对接矩阵 ({draft.stakeholders.length})
          </h3>
          <button type="button" onClick={onAddStakeholder} className={CLIENT_BTN_SECONDARY}>
            <Plus className="w-3.5 h-3.5" />
            新增决策人
          </button>
        </div>

        {draft.stakeholders.length === 0 ? (
          <div className={`py-12 text-center border-y ${CLIENT_DIVIDER} space-y-2`}>
            <User className="w-5 h-5 mx-auto text-zinc-300 dark:text-zinc-600" />
            <p className="text-[12.5px] text-zinc-400">
              尚未录入关键决策人，补充老板与市场对接人的审美及 KPI 偏好将显著提升提案过稿率
            </p>
          </div>
        ) : (
          <div className={`border-t ${CLIENT_DIVIDER} divide-y divide-black/[0.07] dark:divide-white/[0.08]`}>
            {draft.stakeholders.map((st, idx) => {
              const power = st.decisionPower || 'executor'
              const powerMeta = DECISION_POWER_META[power]

              return (
                <div key={st.id} className="py-5 space-y-3.5">
                  {/* Top Row: Name, Role, Decision Power, Contact, Delete */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      value={st.name}
                      onChange={(e) => patchStakeholder(idx, { name: e.target.value })}
                      placeholder="姓名"
                      className={`${CLIENT_INPUT} w-36 font-medium`}
                    />
                    <input
                      value={st.role}
                      onChange={(e) => patchStakeholder(idx, { role: e.target.value })}
                      placeholder="职务（如：品牌市场总监）"
                      className={`${CLIENT_INPUT} w-48`}
                    />
                    <select
                      aria-label="决策权角色"
                      value={power}
                      onChange={(e) =>
                        patchStakeholder(
                          idx,
                          { decisionPower: e.target.value as StakeholderDecisionPower },
                          true
                        )
                      }
                      className={`h-[31px] px-2.5 rounded-lg border text-[12px] font-medium outline-none cursor-pointer ${powerMeta.badgeClass}`}
                    >
                      {(['final', 'key_influencer', 'executor', 'procurement'] as const).map(
                        (key) => (
                          <option key={key} value={key}>
                            {DECISION_POWER_META[key].label}
                          </option>
                        )
                      )}
                    </select>
                    <input
                      value={st.contactInfo || ''}
                      onChange={(e) => patchStakeholder(idx, { contactInfo: e.target.value })}
                      placeholder="联系方式 / 对接节奏备注（纯本地）"
                      className={`${CLIENT_INPUT} flex-1 min-w-[200px]`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate(
                          {
                            stakeholders: draft.stakeholders.filter((s) => s.id !== st.id)
                          },
                          true
                        )
                      }
                      title="移除此决策人"
                      aria-label={`移除 ${st.name}`}
                      className="p-1.5 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Detail Grid: 2x2 */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        审美与调性偏好
                      </label>
                      <input
                        value={st.aestheticPref}
                        onChange={(e) => patchStakeholder(idx, { aestheticPref: e.target.value })}
                        placeholder="偏爱什么风格、材质、参考品牌…"
                        className={`${CLIENT_INPUT} w-full`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        核心考核 KPI 与关切点
                      </label>
                      <input
                        value={st.coreConcern}
                        onChange={(e) => patchStakeholder(idx, { coreConcern: e.target.value })}
                        placeholder="看重社媒声量、私域拉新、成交转化还是成本复用…"
                        className={`${CLIENT_INPUT} w-full`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        沟通与汇报习惯
                      </label>
                      <input
                        value={st.communicationStyle || ''}
                        onChange={(e) =>
                          patchStakeholder(idx, { communicationStyle: e.target.value })
                        }
                        placeholder="例如：先看结论和参考图，反感冗长铺垫…"
                        className={`${CLIENT_INPUT} w-full`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        个人雷区 / 避坑提醒
                      </label>
                      <input
                        value={st.taboos || ''}
                        onChange={(e) => patchStakeholder(idx, { taboos: e.target.value })}
                        placeholder="最反感的方案套路、材质或表述…"
                        className={`${CLIENT_INPUT} w-full`}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Section 2: Brand Absolute Redlines */}
      <section className={`pt-7 border-t ${CLIENT_DIVIDER} space-y-3.5`}>
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
            品牌绝对红线与踩坑清单 ({draft.redlines.length})
          </h3>
        </div>

        <ClientBulletListEditor
          values={draft.redlines}
          onChange={(redlines) => onUpdate({ redlines }, true)}
          placeholder="输入一条绝对红线或历史踩坑约束（如：禁用亮面塑料感材质）按回车添加…"
          addLabel="添加红线"
          accent="amber"
        />
      </section>
    </div>
  )
}
