import React, { useState } from 'react'
import { X } from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { EventType } from '@shared/types'
import { useWorkspaceStore } from '../store/useWorkspaceStore'

export const NewProjectModal: React.FC = () => {
  const { newProjectModalOpen, setNewProjectModalOpen, clients, createProject } =
    useWorkspaceStore()

  const [name, setName] = useState('')
  const [clientId, setClientId] = useState(clients[0]?.id || '')
  const [eventType, setEventType] = useState<EventType>('popup')
  const [city, setCity] = useState('上海')
  const [targetDate, setTargetDate] = useState('2027-04-15')
  const [budgetMin, setBudgetMin] = useState(200000)
  const [budgetMax, setBudgetMax] = useState(350000)
  const [venueType, setVenueType] = useState('商圈室内中庭')
  const [venueAreaSqm, setVenueAreaSqm] = useState(50)
  const [rawBriefText, setRawBriefText] = useState('')

  if (!newProjectModalOpen) return null

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!name.trim()) return
    await createProject({
      name: name.trim(),
      clientId: clientId || clients[0]?.id || '',
      eventType,
      city,
      targetDate,
      budgetMin,
      budgetMax,
      venueType,
      venueAreaSqm,
      rawBriefText
    })
    setName('')
    setRawBriefText('')
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onMouseDown={() => setNewProjectModalOpen(false)}
    >
      <div
        className="w-[620px] max-w-full rounded-2xl bg-white dark:bg-[#1C1D22] shadow-2xl border border-black/[0.1] dark:border-white/[0.12] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
              新建线下活动项目
            </h2>
            <p className="text-[11.5px] text-zinc-400">
              选择垂直场景预设并关联客户大脑，立项后立即进入 Brief 智能拆解与对齐
            </p>
          </div>
          <button
            onClick={() => setNewProjectModalOpen(false)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* Event Type Selector */}
          <div>
            <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
              活动垂直场景预设
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['popup', 'roadshow', 'booth'] as EventType[]).map((type) => {
                const preset = EVENT_DOMAIN_PRESETS[type]
                const active = eventType === type
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setEventType(type)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-[#225d4e] bg-[#225d4e]/[0.07] dark:border-emerald-500 dark:bg-emerald-500/10'
                        : 'border-black/[0.08] dark:border-white/[0.1] hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="text-[12.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                      {preset.shortLabel}
                    </div>
                    <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                      {preset.tagline}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                项目名称 *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：XX品牌春季快闪店"
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none focus:border-[#225d4e]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                关联客户大脑
              </label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none focus:border-[#225d4e]"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}（{c.industry}）
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                城市 / 站点
              </label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                场地类型
              </label>
              <input
                value={venueType}
                onChange={(e) => setVenueType(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                预计面积 (㎡)
              </label>
              <input
                type="number"
                value={venueAreaSqm}
                onChange={(e) => setVenueAreaSqm(Number(e.target.value) || 0)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                预算下限 (¥)
              </label>
              <input
                type="number"
                step={10000}
                value={budgetMin}
                onChange={(e) => setBudgetMin(Number(e.target.value) || 0)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                预算上限 (¥)
              </label>
              <input
                type="number"
                step={10000}
                value={budgetMax}
                onChange={(e) => setBudgetMax(Number(e.target.value) || 0)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                目标开展日
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1">
              直接粘贴客户 Brief / 微信聊天记录（可选，后续也可导入文件）
            </label>
            <textarea
              rows={4}
              value={rawBriefText}
              onChange={(e) => setRawBriefText(e.target.value)}
              placeholder="把客户发来的需求文字、微信群纪要或语音转写直接贴在这里…"
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[12.5px] outline-none focus:border-[#225d4e] leading-relaxed"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNewProjectModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-[12.5px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-[12.5px] font-medium bg-[#225d4e] hover:bg-[#1b4b3e] text-white shadow-xs transition-colors"
            >
              创建项目并开始拆解
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
