import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { EventType } from '@shared/types'
import { useWorkspaceStore } from '../store/useWorkspaceStore'

export const NewProjectModal: React.FC = () => {
  const {
    newProjectModalOpen,
    setNewProjectModalOpen,
    consumeNewProjectPreset,
    clients,
    createProject
  } = useWorkspaceStore()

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

  useEffect(() => {
    if (!newProjectModalOpen) return
    const preset = consumeNewProjectPreset()
    if (preset) {
      if (preset.name !== undefined) setName(preset.name)
      if (preset.clientId !== undefined) setClientId(preset.clientId)
      if (preset.eventType !== undefined) setEventType(preset.eventType)
      if (preset.city !== undefined) setCity(preset.city)
      if (preset.venueType !== undefined) setVenueType(preset.venueType)
      if (preset.venueAreaSqm !== undefined) setVenueAreaSqm(preset.venueAreaSqm)
      if (preset.budgetMin !== undefined) setBudgetMin(preset.budgetMin)
      if (preset.budgetMax !== undefined) setBudgetMax(preset.budgetMax)
      if (preset.rawBriefText !== undefined) setRawBriefText(preset.rawBriefText)
    } else if (!clientId && clients[0]?.id) {
      setClientId(clients[0].id)
    }
  }, [newProjectModalOpen, consumeNewProjectPreset, clients, clientId])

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4"
      onMouseDown={() => setNewProjectModalOpen(false)}
    >
      <div
        className="w-[580px] max-w-full rounded-xl bg-white dark:bg-[#191B1F] shadow-sm border border-black/[0.1] dark:border-white/[0.12] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="h-12 px-5 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">新建项目</h2>
          <button
            type="button"
            onClick={() => setNewProjectModalOpen(false)}
            aria-label="关闭"
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          <div>
            <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              活动场景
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
                    className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-[#225d4e] bg-[#225d4e]/[0.07] dark:border-emerald-500 dark:bg-emerald-500/10 text-zinc-900 dark:text-zinc-100'
                        : 'border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="text-[12.5px] font-medium">{preset.shortLabel}</div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                项目名称 *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：XX 品牌春季快闪"
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none focus:border-[#225d4e]"
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                关联客户
              </label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none focus:border-[#225d4e]"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                城市
              </label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                场地类型
              </label>
              <input
                value={venueType}
                onChange={(e) => setVenueType(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                面积 (㎡)
              </label>
              <input
                type="number"
                value={venueAreaSqm}
                onChange={(e) => setVenueAreaSqm(Number(e.target.value) || 0)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                预算下限 (¥)
              </label>
              <input
                type="number"
                step={10000}
                value={budgetMin}
                onChange={(e) => setBudgetMin(Number(e.target.value) || 0)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                预算上限 (¥)
              </label>
              <input
                type="number"
                step={10000}
                value={budgetMax}
                onChange={(e) => setBudgetMax(Number(e.target.value) || 0)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                开展日期
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              原始 Brief（可选）
            </label>
            <textarea
              rows={3}
              value={rawBriefText}
              onChange={(e) => setRawBriefText(e.target.value)}
              placeholder="粘贴客户需求文本或会议纪要…"
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e] leading-relaxed"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNewProjectModalOpen(false)}
              className="px-3 py-1.5 rounded-lg text-[12.5px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-[12.5px] font-medium bg-[#225d4e] hover:bg-[#1b4b3e] text-white transition-colors"
            >
              创建项目
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
