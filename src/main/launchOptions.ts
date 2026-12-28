import type { AppLaunchContext } from '../shared/types'

const ONBOARDING_DEV_FLAGS = new Set([
  '--onboarding-dev',
  '--onboarding',
  '--dev-onboarding',
  '--force-onboarding'
])

function isTruthyFlagValue(value: string): boolean {
  const normalized = value.trim().toLowerCase()
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on'
}

export function parseLaunchContext(
  argv: string[] = process.argv,
  env: NodeJS.ProcessEnv = process.env
): AppLaunchContext {
  const matchedFlags: string[] = []
  let onboardingDevMode = false

  for (const rawArg of argv.slice(1)) {
    const trimmed = rawArg.trim()
    if (!trimmed.startsWith('--')) continue
    const eqIdx = trimmed.indexOf('=')
    const flagName = (eqIdx >= 0 ? trimmed.slice(0, eqIdx) : trimmed).toLowerCase()
    const flagVal = eqIdx >= 0 ? trimmed.slice(eqIdx + 1) : undefined

    if (ONBOARDING_DEV_FLAGS.has(flagName)) {
      const enabled = flagVal === undefined ? true : isTruthyFlagValue(flagVal)
      if (enabled) {
        onboardingDevMode = true
        matchedFlags.push(flagName)
      }
    }
  }

  if (!onboardingDevMode && env.AE_ONBOARDING_DEV && isTruthyFlagValue(env.AE_ONBOARDING_DEV)) {
    onboardingDevMode = true
    matchedFlags.push('AE_ONBOARDING_DEV=1')
  }

  return {
    platform: process.platform,
    onboardingDevMode,
    launchFlags: [...new Set(matchedFlags)]
  }
}
