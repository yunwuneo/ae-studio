import React, { useState } from 'react'

export interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  size?: 'sm' | 'md'
  ariaLabel?: string
  disabled?: boolean
  className?: string
  id?: string
}

/**
 * Tactile iOS/macOS-style switch with directional thumb squeeze on press
 * and calibrated tactile spring release.
 */
export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  size = 'sm',
  ariaLabel,
  disabled = false,
  className = '',
  id
}) => {
  const [pressed, setPressed] = useState(false)

  const isSm = size === 'sm'
  const trackCls = isSm ? 'w-[26px] h-[15px]' : 'w-[30px] h-[17px]'
  const knobHeight = isSm ? 11 : 13
  const baseWidth = isSm ? 11 : 13
  const squeezeDelta = 3
  const activeWidth = pressed && !disabled ? baseWidth + squeezeDelta : baseWidth
  const maxTravel = isSm ? 11 : 13
  const translateX = checked
    ? pressed && !disabled
      ? maxTravel - squeezeDelta
      : maxTravel
    : 0

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked)
      }}
      onPointerDown={() => {
        if (!disabled) setPressed(true)
      }}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onBlur={() => setPressed(false)}
      onKeyDown={(e) => {
        if (!disabled && (e.key === ' ' || e.key === 'Enter')) {
          setPressed(true)
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          setPressed(false)
        }
      }}
      className={`relative inline-flex shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 select-none ${trackCls} ${
        checked
          ? 'bg-[#225d4e] dark:bg-[#2f7d68]'
          : 'bg-black/[0.13] dark:bg-white/[0.16]'
      } ${disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      <span
        aria-hidden="true"
        style={{
          width: `${activeWidth}px`,
          height: `${knobHeight}px`,
          transform: `translate3d(${translateX}px, 0, 0)`,
          transition:
            'transform 220ms var(--ease-tactile), width 140ms var(--ease-out-expo)'
        }}
        className="pointer-events-none block rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.18)]"
      />
    </button>
  )
}
