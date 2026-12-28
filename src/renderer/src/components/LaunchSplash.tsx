import React, { useEffect, useState } from 'react'
import { BrandMark } from './ui/BrandMark'

export type BootPhase = 'workspace' | 'agents' | 'ready'

interface LaunchSplashProps {
  bootPhase: BootPhase
  initialized: boolean
  waitForAgents: boolean
  onboardingDevMode: boolean
  replayKey: number
  onComplete: () => void
}

export const LaunchSplash: React.FC<LaunchSplashProps> = ({
  bootPhase,
  initialized,
  waitForAgents,
  onboardingDevMode,
  replayKey,
  onComplete
}) => {
  const [minDurationDone, setMinDurationDone] = useState(false)
  const [agentWaitCapped, setAgentWaitCapped] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setMinDurationDone(false)
    setAgentWaitCapped(false)
    setFinishing(false)
    setExiting(false)

    const minTimer = window.setTimeout(
      () => setMinDurationDone(true),
      reduced ? 240 : 1080
    )
    const capTimer = window.setTimeout(
      () => setAgentWaitCapped(true),
      reduced ? 600 : 2100
    )

    return () => {
      window.clearTimeout(minTimer)
      window.clearTimeout(capTimer)
    }
  }, [replayKey])

  const readyToDismiss =
    initialized &&
    minDurationDone &&
    (!waitForAgents || bootPhase === 'ready' || agentWaitCapped)

  useEffect(() => {
    if (readyToDismiss && !finishing) {
      setFinishing(true)
    }
  }, [readyToDismiss, finishing])

  useEffect(() => {
    if (!finishing) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const exitStart = window.setTimeout(() => {
      setExiting(true)
    }, reduced ? 40 : 180)

    const doneTimer = window.setTimeout(() => {
      onComplete()
    }, reduced ? 160 : 500)

    return () => {
      window.clearTimeout(exitStart)
      window.clearTimeout(doneTimer)
    }
  }, [finishing, onComplete])

  const statusText = finishing
    ? '工作空间已就绪'
    : !initialized
      ? '正在加载本地工作区'
      : waitForAgents && bootPhase === 'agents'
        ? '正在探测本机 AI Agent'
        : '正在准备界面'

  return (
    <div
      key={replayKey}
      role="status"
      aria-live="polite"
      aria-label="AE Studio 启动中"
      className={`fixed inset-0 z-[60] h-screen w-screen overflow-hidden flex flex-col items-center justify-center bg-[#F7F7F5] dark:bg-[#111214] select-none transition-all duration-300 ease-out ${
        exiting ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Draggable macOS / Windows titlebar safe zone */}
      <div className="fixed top-0 left-0 right-0 h-11 app-drag" />

      {/* Subtle architectural drafting grid (zero glow / zero neon) */}
      <div className="absolute inset-0 ae-blueprint-grid pointer-events-none" />

      {/* Center focal composition */}
      <div className="relative z-10 flex flex-col items-center">
        <BrandMark animated showGuides className="w-[68px] h-[68px]" />

        <div
          className="mt-5 flex flex-col items-center ae-animate-rise"
          style={{ animationDelay: '220ms' }}
        >
          <h1 className="text-[20px] font-semibold tracking-[-0.025em] text-zinc-900 dark:text-zinc-100">
            AE Studio
          </h1>

          <div className="mt-2.5 w-24 h-px bg-black/[0.1] dark:bg-white/[0.12] ae-animate-rule" />

          <p className="mt-2.5 text-[12px] tracking-[0.05em] text-zinc-500 dark:text-zinc-400">
            客策一体 · 线下活动工作空间
          </p>
        </div>

        {/* Hairline staged progress bar */}
        <div
          className="mt-8 flex flex-col items-center gap-2.5 ae-animate-rise"
          style={{ animationDelay: '360ms' }}
        >
          <div className="w-36 h-[1.5px] rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden relative">
            {finishing ? (
              <div className="h-full w-full bg-[#225d4e] dark:bg-[#4ab394] transition-all duration-200" />
            ) : (
              <div className="h-full w-2/5 rounded-full bg-[#225d4e] dark:bg-[#4ab394] ae-animate-sweep" />
            )}
          </div>

          <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums tracking-[0.01em]">
            {statusText}
          </span>
        </div>
      </div>

      {/* Subtle bottom indicator when Onboarding Dev Mode is active */}
      {onboardingDevMode && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full border border-[#225d4e]/25 dark:border-emerald-400/25 bg-[#225d4e]/[0.06] dark:bg-emerald-400/[0.08] text-[11px] font-mono text-[#225d4e] dark:text-emerald-300 ae-animate-rise"
          style={{ animationDelay: '400ms' }}
        >
          DEV · 新手引导测试模式（本地数据已隔离）
        </div>
      )}
    </div>
  )
}
