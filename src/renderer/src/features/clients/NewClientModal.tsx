import React, { useCallback, useEffect, useId, useState } from 'react'
import type { ClientCooperationStatus, ClientProfile } from '@shared/types'
import { GroupedRow, GroupedSection, INLINE_INPUT } from '../../components/ui/GroupedList'
import { ModalShell } from '../../components/ui/ModalShell'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import {
  SHEET_BTN_PRIMARY,
  SHEET_BTN_SECONDARY,
  SHEET_KBD
} from '../../components/ui/sheetButtons'
import { shortcut } from '../../components/ui/shortcut'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { COOPERATION_STATUS_META, createEmptyClient } from './clientConstants'

interface Props {
  open: boolean
  onClose: () => void
  onCreate: (client: ClientProfile) => Promise<void>
}

export const NewClientModal: React.FC<Props> = ({ open, onClose, onCreate }) => {
  const formId = useId()
  const platform = useWorkspaceStore((s) => s.platform)
  const [name, setName] = useState('')
  const [industry, setIndustry] = useState('')
  const [cooperationStatus, setCooperationStatus] = useState<ClientCooperationStatus>('active')
  const [typicalBudgetRange, setTypicalBudgetRange] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName('')
    setIndustry('')
    setCooperationStatus('active')
    setTypicalBudgetRange('')
    setBusy(false)
  }, [open])

  const doSubmit = useCallback(async (): Promise<void> => {
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      const fresh = createEmptyClient({
        name: name.trim(),
        industry: industry.trim() || '消费品 / 生活方式',
        cooperationStatus,
        typicalBudgetRange: typicalBudgetRange.trim()
      })
      await onCreate(fresh)
    } finally {
      setBusy(false)
    }
  }, [name, busy, industry, cooperationStatus, typicalBudgetRange, onCreate])

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    void doSubmit()
  }

  return (
    <ModalShell
      open={open}
      title="新建客户"
      hideTitle
      size="sm"
      busy={busy}
      onClose={onClose}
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
            disabled={busy}
            onClick={onClose}
            className={SHEET_BTN_SECONDARY}
          >
            取消
          </button>
          <button
            type="submit"
            form={formId}
            disabled={busy || !name.trim()}
            className={SHEET_BTN_PRIMARY}
          >
            {busy ? '创建中…' : '创建客户'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit}>
        <div>
          <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400 pr-8">
            新建客户
          </div>
          <input
            data-autofocus
            required
            aria-label="品牌名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="品牌名称"
            className="mt-1 w-full pr-8 bg-transparent border-0 outline-none text-[20px] font-semibold tracking-[-0.02em] leading-tight text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-300 dark:placeholder:text-zinc-600"
          />
        </div>

        <GroupedSection className="mt-5">
          <GroupedRow label="行业" htmlFor="new-client-industry">
            <input
              id="new-client-industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="美妆香氛 / 消费电子"
              className={`${INLINE_INPUT} w-full`}
            />
          </GroupedRow>
          <GroupedRow label="常规单场预算" htmlFor="new-client-budget" labelWidthClass="w-[96px]">
            <input
              id="new-client-budget"
              value={typicalBudgetRange}
              onChange={(e) => setTypicalBudgetRange(e.target.value)}
              placeholder="25–40 万"
              className={`${INLINE_INPUT} w-full tabular-nums`}
            />
          </GroupedRow>
        </GroupedSection>

        <div className="mt-5">
          <div className="px-3.5 mb-1.5 text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
            合作状态
          </div>
          <SegmentedControl<ClientCooperationStatus>
            semantics="radio"
            fullWidth
            ariaLabel="合作状态"
            value={cooperationStatus}
            onChange={setCooperationStatus}
            options={(['active', 'pitching', 'prospect', 'paused'] as const).map((status) => ({
              value: status,
              label: COOPERATION_STATUS_META[status].label,
              dotClass: COOPERATION_STATUS_META[status].dotClass
            }))}
          />
        </div>
      </form>
    </ModalShell>
  )
}
