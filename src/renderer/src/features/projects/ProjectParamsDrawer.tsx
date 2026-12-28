import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { EventType, Project } from '@shared/types'
import {
  GroupedRow,
  GroupedSection,
  INLINE_DATE_INPUT,
  INLINE_INPUT,
  INLINE_NUMBER_CLEAN,
  INLINE_SELECT,
  SelectChevron
} from '../../components/ui/GroupedList'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { SHEET_BTN_PRIMARY, SHEET_BTN_SECONDARY } from '../../components/ui/sheetButtons'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { getDaysLeft } from './projectProgress'

const EVENT_TYPES: readonly EventType[] = ['popup', 'roadshow', 'booth']

function yuanToWanString(yuan: number): string {
  const wan = Math.max(0, Number.isFinite(yuan) ? yuan : 0) / 10000
  return Number.isInteger(wan) ? String(wan) : String(Number(wan.toFixed(4)))
}

function wanStringToYuan(value: string): number {
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return Math.round(parsed * 10000)
}

export interface ProjectParamsDrawerProps {
  project: Project
  open: boolean
  onClose: () => void
}

/**
 * Shared slide-over drawer for editing core project parameters from both
 * ProjectHomeView and BriefView using Apple-style grouped inset rows.
 */
export const ProjectParamsDrawer: React.FC<ProjectParamsDrawerProps> = ({
  project,
  open,
  onClose
}) => {
  const { clients, updateProject, notify } = useWorkspaceStore()

  const [name, setName] = useState(project.name)
  const [clientId, setClientId] = useState(project.clientId)
  const [eventType, setEventType] = useState<EventType>(project.eventType)
  const [city, setCity] = useState(project.city)
  const [targetDate, setTargetDate] = useState(project.targetDate)
  const [venueType, setVenueType] = useState(project.venueType)
  const [venueAreaSqm, setVenueAreaSqm] = useState(String(project.venueAreaSqm))
  const [budgetMinWan, setBudgetMinWan] = useState(() => yuanToWanString(project.budgetMin))
  const [budgetMaxWan, setBudgetMaxWan] = useState(() => yuanToWanString(project.budgetMax))
  const [saving, setSaving] = useState(false)

  const wasOpenRef = useRef(false)
  const prevProjectIdRef = useRef(project.id)

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current
    const switchedProject = open && prevProjectIdRef.current !== project.id
    wasOpenRef.current = open
    prevProjectIdRef.current = project.id
    if (!justOpened && !switchedProject) return

    setName(project.name)
    setClientId(project.clientId)
    setEventType(project.eventType)
    setCity(project.city)
    setTargetDate(project.targetDate)
    setVenueType(project.venueType)
    setVenueAreaSqm(String(project.venueAreaSqm))
    setBudgetMinWan(yuanToWanString(project.budgetMin))
    setBudgetMaxWan(yuanToWanString(project.budgetMax))
    setSaving(false)
  }, [open, project])

  const parsedMinYuan = wanStringToYuan(budgetMinWan)
  const parsedMaxYuan = wanStringToYuan(budgetMaxWan)
  const budgetReversed =
    budgetMinWan.trim() !== '' &&
    budgetMaxWan.trim() !== '' &&
    parsedMinYuan > parsedMaxYuan

  const daysLeft = useMemo(() => getDaysLeft(targetDate), [targetDate])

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

  const hasClientOption = Boolean(clientId && clients.some((c) => c.id === clientId))

  const handleSave = useCallback(async (): Promise<void> => {
    const trimmedName = name.trim()
    if (!trimmedName || saving) return
    let finalMin = wanStringToYuan(budgetMinWan)
    let finalMax = wanStringToYuan(budgetMaxWan)
    if (finalMin > finalMax) {
      ;[finalMin, finalMax] = [finalMax, finalMin]
    }
    const parsedArea = Number.parseFloat(venueAreaSqm)
    const latest =
      useWorkspaceStore.getState().projects.find((p) => p.id === project.id) || project

    setSaving(true)
    try {
      await updateProject({
        ...latest,
        name: trimmedName,
        clientId,
        eventType,
        city: city.trim(),
        targetDate,
        venueType: venueType.trim(),
        venueAreaSqm: Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : 0,
        budgetMin: finalMin,
        budgetMax: finalMax
      })
      notify('项目参数已更新', 'success')
      onClose()
    } catch (error) {
      notify(error instanceof Error ? error.message : '无法保存项目参数', 'error')
    } finally {
      setSaving(false)
    }
  }, [
    name,
    saving,
    budgetMinWan,
    budgetMaxWan,
    venueAreaSqm,
    project,
    updateProject,
    clientId,
    eventType,
    city,
    targetDate,
    venueType,
    notify,
    onClose
  ])

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    void handleSave()
  }

  return (
    <SlideOverDrawer
      open={open}
      title="项目基础参数"
      subtitle={project.name}
      widthClass="w-[440px]"
      onClose={() => {
        if (!saving) onClose()
      }}
      footer={
        <>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className={SHEET_BTN_SECONDARY}
          >
            取消
          </button>
          <button
            type="submit"
            form="project-params-form"
            disabled={saving || !name.trim()}
            className={SHEET_BTN_PRIMARY}
          >
            {saving ? '保存中…' : '保存参数'}
          </button>
        </>
      }
    >
      <form
        id="project-params-form"
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (name.trim()) void handleSave()
          }
        }}
        className="space-y-5"
      >
        <div>
          <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
            项目名称
          </div>
          <input
            required
            data-autofocus
            aria-label="项目名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="项目名称"
            className="mt-1 w-full bg-transparent border-0 outline-none text-[20px] font-semibold tracking-[-0.02em] leading-tight text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-300 dark:placeholder:text-zinc-600"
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

        <GroupedSection caption="基本信息">
          <GroupedRow label="关联客户" htmlFor="project-params-client">
            <SelectChevron className="max-w-full">
              <select
                id="project-params-client"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className={`${INLINE_SELECT} max-w-[240px]`}
              >
                {!hasClientOption && (
                  <option value="">{clients.length === 0 ? '暂无客户' : '未关联客户'}</option>
                )}
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </SelectChevron>
          </GroupedRow>

          <GroupedRow label="开展日期" htmlFor="project-params-date" trailing={daysBadge}>
            <input
              id="project-params-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className={INLINE_DATE_INPUT}
            />
          </GroupedRow>

          <GroupedRow label="城市" htmlFor="project-params-city">
            <input
              id="project-params-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="城市 / 商圈"
              className={`${INLINE_INPUT} w-full`}
            />
          </GroupedRow>

          <GroupedRow label="场地" htmlFor="project-params-venue">
            <input
              id="project-params-venue"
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
            htmlFor="project-params-budget-min"
            trailing={
              budgetReversed ? (
                <span className="text-[11px] text-amber-600 dark:text-amber-400 whitespace-nowrap ml-1">
                  保存时自动对调
                </span>
              ) : undefined
            }
          >
            <span className="text-zinc-400 dark:text-zinc-500 shrink-0">¥</span>
            <input
              id="project-params-budget-min"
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
      </form>
    </SlideOverDrawer>
  )
}
