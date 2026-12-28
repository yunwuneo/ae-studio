import { execFile } from 'child_process'
import fs from 'fs'
import path from 'path'
import { promisify } from 'util'
import type {
  AICapability,
  AIProviderKind,
  AgentStreamPayload,
  ProviderDetectionResult,
  ProviderTestResult,
  ProviderUserConfig,
  ReasoningEffort
} from '../../shared/types'

const execFileAsync = promisify(execFile)

export interface AdapterRunContext {
  runId: string
  capability: AICapability
  workspaceDir: string
  assetsDir: string
  projectSlug: string
  systemInstruction: string
  prompt: string
  modelOverride?: string
  reasoningEffort?: ReasoningEffort
  config: ProviderUserConfig
  signal: AbortSignal
  emit: (event: AgentStreamPayload) => void
  /**
   * Optional multi-turn tool-loop hook. Given the assistant output of the current turn,
   * returns the next user/tool-result prompt to continue the same conversation, or null to finish.
   */
  continueTurn?: (assistantOutput: string, turnIndex: number) => Promise<string | null>
}

export interface AdapterRunResult {
  rawOutput: string
  generatedImagePath?: string
  generatedAssetUrl?: string
}

export interface AIProviderAdapter {
  readonly kind: AIProviderKind
  readonly label: string
  readonly category: 'local-agent' | 'api' | 'builtin'
  detect(config: ProviderUserConfig): Promise<ProviderDetectionResult>
  testConnection(config: ProviderUserConfig, workspaceDir: string): Promise<ProviderTestResult>
  run(ctx: AdapterRunContext): Promise<AdapterRunResult>
}

export async function resolveBinaryPath(
  candidates: string[],
  customPath?: string
): Promise<string | undefined> {
  if (customPath && customPath.trim()) {
    const expanded = customPath.trim().replace(/^~(?=\/)/, process.env.HOME || '')
    if (fs.existsSync(expanded)) {
      return expanded
    }
  }

  const home = process.env.HOME || ''
  const extraDirs = [
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(home, '.local', 'bin'),
    path.join(home, '.npm-global', 'bin'),
    path.join(home, '.bun', 'bin'),
    path.join(home, '.antigravity', 'bin'),
    path.join(home, '.gemini', 'bin'),
    '/Applications/Antigravity.app/Contents/Resources/app/bin'
  ]

  const envPath = (process.env.PATH || '').split(path.delimiter)
  const searchDirs = [...new Set([...envPath, ...extraDirs])].filter(Boolean)

  for (const name of candidates) {
    for (const dir of searchDirs) {
      const full = path.join(dir, name)
      try {
        fs.accessSync(full, fs.constants.X_OK)
        return full
      } catch {
        // continue
      }
    }
  }

  const locator = process.platform === 'win32' ? 'where' : 'which'
  for (const name of candidates) {
    try {
      const { stdout } = await execFileAsync(locator, [name], { timeout: 2500 })
      const first = stdout.trim().split(/\r?\n/)[0]?.trim()
      if (first) return first
    } catch {
      // continue
    }
  }

  return undefined
}

export async function readBinaryVersion(binPath: string): Promise<string | undefined> {
  try {
    const { stdout, stderr } = await execFileAsync(binPath, ['--version'], { timeout: 3000 })
    const raw = (stdout || stderr || '').trim().split(/\r?\n/)[0]?.trim()
    return raw ? raw.slice(0, 80) : undefined
  } catch {
    return undefined
  }
}

export function splitArgs(raw?: string): string[] {
  if (!raw || !raw.trim()) return []
  const matches = raw.match(/(?:[^\s"]+|"[^"]*")+/g) || []
  return matches.map((m) => m.replace(/^"|"$/g, ''))
}
