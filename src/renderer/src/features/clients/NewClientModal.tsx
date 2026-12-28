import React, { useState } from 'react'
import { X } from 'lucide-react'
import type { ClientCooperationStatus, ClientProfile } from '@shared/types'
import {
  BRAND_TIER_PRESETS,
  CLIENT_BTN_GHOST,
  CLIENT_BTN_PRIMARY,
  CLIENT_DIVIDER,
  CLIENT_INPUT,
  COOPERATION_STATUS_META,
  createEmptyClient
} from './clientConstants'

interface Props {
  onClose: () => void
  onCreate: (client: ClientProfile) => Promise<void>
}

export const NewClientModal: React.FC<Props> = ({ onClose, onCreate }) => {
  const [name, setName] = useState('')
  const [englishName, setEnglishName] = useState('')
  const [industry, setIndustry] = useState('')
  const [brandTier, setBrandTier] = useState('')
  const [cooperationStatus, setCooperationStatus] = useState<ClientCooperationStatus>('active')
  const [typicalBudgetRange, setTypicalBudgetRange] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      const fresh = createEmptyClient({
        name: name.trim(),
        englishName: englishName.trim(),
        industry: industry.trim() || '消费品 / 生活方式',
        brandTier: brandTier.trim(),
        cooperationStatus,
        typicalBudgetRange: typicalBudgetRange.trim()
      })
      await onCreate(fresh)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4"
      onMouseDown={() => {
        if (!busy) onClose()
      }}
    >
      <div
        className={`w-[500px] max-w-full rounded-xl bg-white dark:bg-[#191B1F] shadow-sm border border-black/[0.1] dark:border-white/[0.12] overflow-hidden`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className={`h-12 px-5 border-b ${CLIENT_DIVIDER} flex items-center justify-between`}>
          <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">新建客户档案</h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="关闭"
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                客户 / 品牌名称 *
              </label>
              <input
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：松间集"
                className={`${CLIENT_INPUT} w-full`}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                英文名 / 简称
              </label>
              <input
                value={englishName}
                onChange={(e) => setEnglishName(e.target.value)}
                placeholder="例如：SONGJIAN"
                className={`${CLIENT_INPUT} w-full`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                所属行业 *
              </label>
              <input
                required
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="例如：美妆香氛 / 消费电子 / 户外运动"
                className={`${CLIENT_INPUT} w-full`}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                常规单场预算
              </label>
              <input
                value={typicalBudgetRange}
                onChange={(e) => setTypicalBudgetRange(e.target.value)}
                placeholder="例如：25–40 万"
                className={`${CLIENT_INPUT} w-full tabular-nums`}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
              品牌定位 / 价位带
            </label>
            <input
              list="ae-brand-tier-presets"
              value={brandTier}
              onChange={(e) => setBrandTier(e.target.value)}
              placeholder="选择或输入，例如：轻奢设计师品牌"
              className={`${CLIENT_INPUT} w-full`}
            />
            <datalist id="ae-brand-tier-presets">
              {BRAND_TIER_PRESETS.map((tier) => (
                <option key={tier} value={tier} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
              当前合作状态
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['active', 'pitching', 'prospect', 'paused'] as const).map((st) => {
                const meta = COOPERATION_STATUS_META[st]
                const selected = cooperationStatus === st
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCooperationStatus(st)}
                    className={`px-2.5 py-1.5 rounded-lg border text-[12px] flex items-center justify-center gap-1.5 transition-colors ${
                      selected
                        ? 'border-[#225d4e] bg-[#225d4e]/[0.08] text-[#225d4e] dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-300 font-medium'
                        : 'border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                    <span>{meta.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={onClose} className={CLIENT_BTN_GHOST}>
              取消
            </button>
            <button type="submit" disabled={busy || !name.trim()} className={CLIENT_BTN_PRIMARY}>
              {busy ? '创建中…' : '创建并进入全页档案'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
