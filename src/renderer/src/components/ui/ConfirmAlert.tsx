import React from 'react'
import { Trash2 } from 'lucide-react'
import { ModalShell } from './ModalShell'
import { SHEET_BTN_DESTRUCTIVE, SHEET_BTN_SECONDARY } from './sheetButtons'

export interface ConfirmAlertProps {
  open: boolean
  title: string
  description: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  icon?: React.ReactNode
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Compact 300px Apple-style destructive confirmation alert.
 * Default keyboard focus lands on the cancel button for safety.
 */
export const ConfirmAlert: React.FC<ConfirmAlertProps> = ({
  open,
  title,
  description,
  confirmLabel = '删除',
  cancelLabel = '取消',
  icon,
  busy = false,
  onConfirm,
  onCancel
}) => (
  <ModalShell
    open={open}
    title={title}
    variant="alert"
    size="alert"
    busy={busy}
    onClose={onCancel}
  >
    <div className="flex flex-col items-center text-center">
      <div className="w-9 h-9 rounded-full bg-rose-500/10 grid place-items-center text-rose-600 dark:text-rose-400 shrink-0">
        {icon ?? <Trash2 className="w-4 h-4" strokeWidth={2} />}
      </div>
      <h3 className="mt-3 text-[14px] font-semibold tracking-[-0.01em] text-zinc-900 dark:text-zinc-50 leading-snug break-words max-w-full">
        {title}
      </h3>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        {description}
      </p>
      <div className="mt-5 w-full grid grid-cols-2 gap-2">
        <button
          type="button"
          data-autofocus
          disabled={busy}
          onClick={onCancel}
          className={`${SHEET_BTN_SECONDARY} w-full`}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`${SHEET_BTN_DESTRUCTIVE} w-full`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </ModalShell>
)
