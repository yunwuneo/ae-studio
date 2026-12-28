import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { EventType } from '@shared/types'
import { getDaysLeft } from '../features/projects/projectProgress'
import { useWorkspaceStore } from '../store/useWorkspaceStore'
import {
  Disclosure,
  GroupedRow,
  GroupedSection,
  INLINE_DATE_INPUT,
  INLINE_INPUT,
  INLINE_NUMBER_CLEAN,
  INLINE_SELECT,
  SelectChevron
} from './ui/GroupedList'
import { ModalShell } from './ui/ModalShell'
import { SegmentedControl } from './ui/SegmentedControl'
import { SHEET_BTN_PRIMARY, SHEET_BTN_SECONDARY, SHEET_KBD } from './ui/sheetButtons'
import { shortcut } from './ui/shortcut'

function getDefaultTargetDate(daysAhead = 60): string {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + daysAhead)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function yuanToWanString(yuan: number): string {
  const wan = Math.max(0, Number.isFinite(yuan) ? yuan : 0) / 10000
  return String(Number(wan.toFixed(4)))
}

function wanStringToYuan(value: string): number {
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return Math.round(parsed * 10000)
}

const EVENT_TYPES: EventType[] = ['popup', 'roadshow', 'booth']

export const NewProjectModal: React.FC = () => {
  const {
    platform,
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
  const [targetDate, setTargetDate] = useState(() => getDefaultTargetDate(60))
  const [budgetMinWan, setBudgetMinWan] = useState('20')
  const [budgetMaxWan, setBudgetMaxWan] = useState('35')
  const [venueType, setVenueType] = useState('商圈室内中庭')
  const [venueAreaSqm, setVenueAreaSqm] = useState('50')
  const [rawBriefText, setRawBriefText] = useState('')
  const [briefOpen, setBriefOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    const opening = newProjectModalOpen && !wasOpenRef.current
    wasOpenRef.current = newProjectModalOpen
    if (!opening) return

    const preset = consumeNewProjectPreset()
    setName(preset?.name ?? '')
    setClientId(preset?.clientId || clients[0]?.id || '')
    setEventType(preset?.eventType ?? 'popup')
    setCity(preset?.city ?? '上海')
    setTargetDate(preset?.targetDate ?? getDefaultTargetDate(60))
    setBudgetMinWan(preset?.budgetMin !== undefined ? yuanToWanString(preset.budgetMin) : '20')
    setBudgetMaxWan(preset?.budgetMax !== undefined ? yuanToWanString(preset.budgetMax) : '35')
    setVenueType(preset?.venueType ?? '商圈室内中庭')
    setVenueAreaSqm(preset?.venueAreaSqm !== undefined ? String(preset.venueAreaSqm) : '50')
    const nextRawBrief = preset?.rawBriefText ?? ''
    setRawBriefText(nextRawBrief)
    setBriefOpen(Boolean(nextRawBrief.trim()))
  }, [newProjectModalOpen, consumeNewProjectPreset, clients])

  useEffect(() => {
    if (newProjectModalOpen && !clientId && clients[0]?.id) {
      setClientId(clients[0].id)
    }
  }, [newProjectModalOpen, clientId, clients])

  const parsedMinYuan = wanStringToYuan(budgetMinWan)
  const parsedMaxYuan = wanStringToYuan(budgetMaxWan)
  const budgetReversed =
    budgetMinWan.trim() !== '' &&
    budgetMaxWan.trim() !== '' &&
    parsedMinYuan > parsedMaxYuan

  const daysLeft = useMemo(() => getDaysLeft(targetDate), [targetDate])

  const doSubmit = useCallback(async (): Promise<void> => {
    const trimmedName = name.trim()
    if (!trimmedName || submitting) return
    let finalMin = wanStringToYuan(budgetMinWan)
    let finalMax = wanStringToYuan(budgetMaxWan)
    if (finalMin > finalMax) {
      ;[finalMin, finalMax] = [finalMax, finalMin]
    }
    const parsedArea = Number.parseFloat(venueAreaSqm)
    setSubmitting(true)
    try {
      await createProject({
        name: trimmedName,
        clientId: clientId || clients[0]?.id || '',
        eventType,
        city: city.trim(),
        targetDate,
        budgetMin: finalMin,
        budgetMax: finalMax,
        venueType: venueType.trim(),
        venueAreaSqm: Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : 0,
        rawBriefText
      })
      setName('')
      setRawBriefText('')
      setBriefOpen(false)
      setTargetDate(getDefaultTargetDate(60))
    } finally {
      setSubmitting(false)
    }
  }, [
    name,
    submitting,
    budgetMinWan,
    budgetMaxWan,
    venueAreaSqm,
    createProject,
    clientId,
    clients,
    eventType,
    city,
    targetDate,
    venueType,
    rawBriefText
  ])

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    void doSubmit()
  }

  const daysBadge =
    daysLeft === null ? null : daysLeft < 0 ? (
      <span className="text-[12px] tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
        已过 {Math.abs(daysLeft)} 天
      </span>
    ) : daysLeft === 0 ? (
      <span className="text-[12px] tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
        今天
      </span>
    ) : (
      <span
        className={`text-[12px] tabular-nums whitespace-nowrap ${
          daysLeft <= 7
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-zinc-400 dark:text-zinc-500'
        }`}
      >
        D-{daysLeft}
      </span>
    )

  const briefCharCount = rawBriefText.trim().length

  return (
    <ModalShell
      open={newProjectModalOpen}
      title="新建项目"
      hideTitle
      size="md"
      busy={submitting}
      onClose={() => setNewProjectModalOpen(false)}
      onSubmitShortcut={() => {
        if (name.trim()) void doSubmit()
      }}
      footerHint={
        <>
          <kbd className={SHEET_KBD}>{shortcut(platform, '↵')}</kbd>
          <span>创建</span>
        </>
      }
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setNewProjectModalOpen(false)}
            className={SHEET_BTN_SECONDARY}
          >
            取消
          </button>
          <button
            type="submit"
            form="new-project-form"
            disabled={submitting || !name.trim()}
            className={SHEET_BTN_PRIMARY}
          >
            {submitting ? '创建中…' : '创建项目'}
          </button>
        </>
      }
    >
      <form id="new-project-form" onSubmit={handleSubmit}>
        <div>
          <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400 pr-8">
            新建项目
          </div>
          <input
            required
            data-autofocus
            aria-label="项目名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="项目名称"
            className="mt-1 w-full pr-8 bg-transparent border-0 outline-none text-[22px] font-semibold tracking-[-0.02em] leading-tight text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-300 dark:placeholder:text-zinc-600"
          />
          <SegmentedControl<EventType>
            semantics="radio"
            size="sm"
            ariaLabel="活动场景"
            className="mt-3"
            value={eventType}
            onChange={setEventType}
            options={EVENT_TYPES.map((type) => ({
              value: type,
              label: EVENT_DOMAIN_PRESETS[type].shortLabel
            }))}
          />
        </div>

        <GroupedSection className="mt-5">
          <GroupedRow label="客户" htmlFor="new-project-client">
            <SelectChevron className="max-w-full">
              <select
                id="new-project-client"
                value={clientId}
                disabled={clients.length === 0}
                onChange={(e) => setClientId(e.target.value)}
                className={`${INLINE_SELECT} max-w-[260px]`}
              >
                {clients.length === 0 ? (
                  <option value="">暂无客户</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </SelectChevron>
          </GroupedRow>

          <GroupedRow label="开展日期" htmlFor="new-project-date" trailing={daysBadge}>
            <input
              id="new-project-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className={INLINE_DATE_INPUT}
            />
          </GroupedRow>

          <GroupedRow label="城市" htmlFor="new-project-city">
            <input
              id="new-project-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="城市 / 商圈"
              className={`${INLINE_INPUT} w-full`}
            />
          </GroupedRow>

          <GroupedRow label="场地" htmlFor="new-project-venue">
            <input
              id="new-project-venue"
              value={venueType}
              onChange={(e) => setVenueType(e.target.value)}
              placeholder="商圈中庭 / 展馆"
              className={`${INLINE_INPUT} flex-1 -mr-0`}
            />
            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600 shrink-0">
              ·
            </span>
            <input
              type="number"
              step="any"
              min={0}
              aria-label="场地面积（平方米）"
              value={venueAreaSqm}
              onChange={(e) => setVenueAreaSqm(e.target.value)}
              placeholder="0"
              className={`${INLINE_INPUT} ${INLINE_NUMBER_CLEAN} w-[48px] shrink-0 tabular-nums -mr-0`}
            />
            <span className="text-[12.5px] text-zinc-400 dark:text-zinc-500 shrink-0">㎡</span>
          </GroupedRow>

          <GroupedRow
            label="目标预算"
            htmlFor="new-project-budget-min"
            trailing={
              budgetReversed ? (
                <span className="text-[11px] text-amber-600 dark:text-amber-400 whitespace-nowrap ml-1">
                  提交时自动对调
                </span>
              ) : undefined
            }
          >
            <span className="text-zinc-400 dark:text-zinc-500 shrink-0">¥</span>
            <input
              id="new-project-budget-min"
              type="number"
              step="any"
              min="0"
              aria-label="预算下限（万元）"
              value={budgetMinWan}
              onChange={(e) => setBudgetMinWan(e.target.value)}
              placeholder="0"
              className={`${INLINE_INPUT} ${INLINE_NUMBER_CLEAN} w-[52px] shrink-0 tabular-nums -mr-0`}
            />
            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600 shrink-0">
              –
            </span>
            <input
              type="number"
              step="any"
              min="0"
              aria-label="预算上限（万元）"
              value={budgetMaxWan}
              onChange={(e) => setBudgetMaxWan(e.target.value)}
              placeholder="0"
              className={`${INLINE_INPUT} ${INLINE_NUMBER_CLEAN} w-[52px] shrink-0 tabular-nums -mr-0`}
            />
            <span className="text-[12.5px] text-zinc-400 dark:text-zinc-500 shrink-0">万</span>
          </GroupedRow>
        </GroupedSection>

        <Disclosure
          className="mt-4"
          label="原始 Brief"
          hint={briefCharCount > 0 ? `${briefCharCount} 字` : '可选'}
          open={briefOpen}
          onOpenChange={setBriefOpen}
        >
          <textarea
            rows={4}
            aria-label="原始 Brief"
            value={rawBriefText}
            onChange={(e) => setRawBriefText(e.target.value)}
            placeholder="粘贴客户需求或会议纪要"
            className="ae-well w-full border-0 px-3.5 py-3 text-[13px] leading-[1.65] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 resize-none min-h-[112px] max-h-[220px] outline-none focus:ring-2 focus:ring-[#225d4e]/25 dark:focus:ring-[#5cb89e]/30"
          />
        </Disclosure>
      </form>
    </ModalShell>
  )
}
