import { spawn } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { PROVIDER_MODEL_CATALOG } from '../../../shared/presets'
import type {
  ProviderDetectionResult,
  ProviderModelOption,
  ProviderTestResult,
  ProviderUserConfig,
  ReasoningEffort
} from '../../../shared/types'
import {
  readBinaryVersion,
  resolveBinaryPath,
  splitArgs,
  type AIProviderAdapter,
  type AdapterRunContext,
  type AdapterRunResult
} from '../types'

const CANDIDATE_BINARIES = ['codex']
const VALID_EFFORTS = new Set<ReasoningEffort>(['low', 'medium', 'high', 'xhigh', 'max', 'ultra'])

function parseEffort(val: unknown): ReasoningEffort | undefined {
  const s = String(val || '').trim().toLowerCase() as ReasoningEffort
  return VALID_EFFORTS.has(s) ? s : undefined
}

function normalizeCodexModelList(rawItems: unknown[]): {
  models: ProviderModelOption[]
  defaultModel?: string
  defaultEffort?: ReasoningEffort
} {
  const models: ProviderModelOption[] = []
  const seen = new Set<string>()
  let defaultModel: string | undefined
  let defaultEffort: ReasoningEffort | undefined

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Record<string, unknown>
    const id = String(item.id || item.model || item.slug || '').trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    const label = String(item.displayName || item.display_name || item.name || id).trim()
    const isDefault = Boolean(item.isDefault || item.is_default)
    const rawEfforts = Array.isArray(item.supportedReasoningEfforts)
      ? item.supportedReasoningEfforts
      : Array.isArray(item.supported_reasoning_levels)
        ? item.supported_reasoning_levels
        : []
    const efforts = rawEfforts
      .map((e) =>
        typeof e === 'string'
          ? parseEffort(e)
          : parseEffort((e as Record<string, unknown>)?.reasoningEffort ?? (e as Record<string, unknown>)?.effort)
      )
      .filter((v): v is ReasoningEffort => Boolean(v))
    const itemDefaultEffort =
      parseEffort(item.defaultReasoningEffort ?? item.default_reasoning_level) || efforts[0]

    if (isDefault && !defaultModel) {
      defaultModel = id
      defaultEffort = itemDefaultEffort
    }
    models.push({
      id,
      label,
      isDefault,
      defaultEffort: itemDefaultEffort,
      efforts: efforts.length > 0 ? efforts : undefined
    })
  }

  return {
    models,
    defaultModel: defaultModel || models[0]?.id,
    defaultEffort: defaultEffort || models[0]?.defaultEffort
  }
}

async function probeCodexAppServerModels(binPath: string): Promise<{
  models: ProviderModelOption[]
  defaultModel?: string
  defaultEffort?: ReasoningEffort
}> {
  return new Promise((resolve) => {
    const child = spawn(binPath, ['app-server'], {
      cwd: process.cwd(),
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe']
    })

    let buf = ''
    let settled = false
    const finish = (res: {
      models: ProviderModelOption[]
      defaultModel?: string
      defaultEffort?: ReasoningEffort
    }): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        child.kill('SIGTERM')
      } catch {
        // ignore
      }
      resolve(res)
    }

    const timer = setTimeout(() => finish({ models: [] }), 4500)
    child.on('error', () => finish({ models: [] }))
    child.on('close', () => finish({ models: [] }))
    child.stderr.on('data', () => undefined)

    child.stdout.on('data', (chunk: Buffer) => {
      buf += chunk.toString('utf-8')
      const lines = buf.split('\n')
      buf = lines.pop() || ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        try {
          const msg = JSON.parse(trimmed) as {
            id?: number
            result?: { data?: unknown[]; models?: unknown[] }
            error?: unknown
          }
          if (msg.id === 1 && !msg.error) {
            child.stdin.write(
              JSON.stringify({ jsonrpc: '2.0', method: 'initialized', params: {} }) + '\n',
              'utf-8'
            )
            child.stdin.write(
              JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'model/list', params: { limit: 40 } }) +
                '\n',
              'utf-8'
            )
          } else if (msg.id === 2) {
            const list = Array.isArray(msg.result?.data)
              ? msg.result!.data
              : Array.isArray(msg.result?.models)
                ? msg.result!.models
                : []
            finish(normalizeCodexModelList(list))
          }
        } catch {
          // ignore
        }
      }
    })

    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { clientInfo: { name: 'ae-studio', version: '0.1.0' }, capabilities: {} }
      }) + '\n',
      'utf-8'
    )
  })
}

function readCodexModelsCache(): {
  models: ProviderModelOption[]
  defaultModel?: string
  defaultEffort?: ReasoningEffort
} {
  try {
    const cacheFile = path.join(os.homedir(), '.codex', 'models_cache.json')
    if (!fs.existsSync(cacheFile)) return { models: [] }
    const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf-8')) as {
      models?: unknown[]
      data?: unknown[]
    }
    const list = Array.isArray(parsed.models)
      ? parsed.models
      : Array.isArray(parsed.data)
        ? parsed.data
        : []
    return normalizeCodexModelList(list)
  } catch {
    return { models: [] }
  }
}

export class CodexAdapter implements AIProviderAdapter {
  public readonly kind = 'local-codex' as const
  public readonly label = 'OpenAI Codex (本地 Agent)'
  public readonly category = 'local-agent' as const

  public async detect(config: ProviderUserConfig): Promise<ProviderDetectionResult> {
    const binPath = await resolveBinaryPath(CANDIDATE_BINARIES, config.customBinaryPath)
    if (!binPath) {
      return {
        kind: this.kind,
        label: this.label,
        category: this.category,
        available: false,
        statusMessage: '未检测到本机 codex CLI，安装后即可零 API 门槛接入'
      }
    }

    const version = await readBinaryVersion(binPath)
    let probed = await probeCodexAppServerModels(binPath)
    let modelSource: 'live' | 'fallback' = 'live'
    if (probed.models.length === 0) {
      probed = readCodexModelsCache()
    }
    if (probed.models.length === 0) {
      const fallback = PROVIDER_MODEL_CATALOG[this.kind]
      probed = {
        models: fallback.models,
        defaultModel: fallback.defaultModel,
        defaultEffort: fallback.defaultEffort
      }
      modelSource = 'fallback'
    }

    return {
      kind: this.kind,
      label: this.label,
      category: this.category,
      available: true,
      executablePath: binPath,
      version,
      models: probed.models,
      defaultModel: probed.defaultModel,
      defaultEffort: probed.defaultEffort,
      modelSource,
      statusMessage: version ? `已就绪 (${version})` : '已检测到本机 codex CLI'
    }
  }

  public async testConnection(
    config: ProviderUserConfig,
    workspaceDir: string
  ): Promise<ProviderTestResult> {
    const started = Date.now()
    const binPath = await resolveBinaryPath(CANDIDATE_BINARIES, config.customBinaryPath)
    if (!binPath) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: '未找到 codex CLI 可执行文件'
      }
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30000)
    try {
      const res = await this.run({
        runId: `test-${Date.now()}`,
        capability: 'brief_decode',
        workspaceDir,
        assetsDir: workspaceDir,
        projectSlug: 'test',
        systemInstruction: '你是连通性测试助手，不要执行任何命令，直接回复：CODEX_OK',
        prompt: '请直接回复 CODEX_OK',
        config,
        signal: controller.signal,
        emit: () => undefined
      })
      clearTimeout(timer)
      return {
        ok: true,
        latencyMs: Date.now() - started,
        message: `Codex 连通测试成功：${res.rawOutput.slice(0, 60)}`
      }
    } catch (err) {
      clearTimeout(timer)
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : 'Codex 连接失败'
      }
    }
  }

  public async run(ctx: AdapterRunContext): Promise<AdapterRunResult> {
    const binPath = await resolveBinaryPath(CANDIDATE_BINARIES, ctx.config.customBinaryPath)
    if (!binPath) {
      throw new Error('未找到本地 OpenAI Codex 可执行文件')
    }

    ctx.emit({
      type: 'status',
      message: `正在通过本机 Codex CLI 执行任务（工作目录已挂载项目 .ae-context/）…`
    })

    const transcript: Array<{ role: 'user' | 'assistant'; content: string }> = [
      { role: 'user', content: ctx.prompt }
    ]
    let turnIndex = 0
    let lastOutput = ''

    while (true) {
      const conversationBody =
        transcript.length === 1
          ? transcript[0].content
          : transcript
              .map((m) => `${m.role === 'user' ? '【用户/工具执行反馈】' : '【你的上一轮输出】'}\n${m.content}`)
              .join('\n\n')
      const combinedPrompt = `${ctx.systemInstruction}\n\n${conversationBody}`
      const turnOutput = await this.runSingleCodexTurn(binPath, combinedPrompt, turnIndex, ctx)
      lastOutput = turnOutput

      if (!ctx.continueTurn) break
      const nextPrompt = await ctx.continueTurn(turnOutput, turnIndex)
      turnIndex += 1
      if (nextPrompt === null) break
      transcript.push({ role: 'assistant', content: turnOutput })
      transcript.push({ role: 'user', content: nextPrompt })
    }

    return { rawOutput: lastOutput }
  }

  private async runSingleCodexTurn(
    binPath: string,
    combinedPrompt: string,
    turnIndex: number,
    ctx: AdapterRunContext
  ): Promise<string> {
    const ctxDir = path.join(ctx.workspaceDir, '.ae-context')
    fs.mkdirSync(ctxDir, { recursive: true })
    const outputFile = path.join(ctxDir, `codex-last-${ctx.runId}-${turnIndex}.txt`)
    const extra = splitArgs(ctx.config.extraArgs)

    const args: string[] = [
      'exec',
      '--json',
      '--ephemeral',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      '--cd',
      ctx.workspaceDir,
      '--output-last-message',
      outputFile
    ]

    if (ctx.modelOverride && ctx.modelOverride !== 'auto') {
      args.push('--model', ctx.modelOverride)
    }
    if (ctx.reasoningEffort) {
      args.push('-c', `model_reasoning_effort=${ctx.reasoningEffort}`)
    }
    if (extra.length > 0) {
      args.push(...extra)
    }
    // Read prompt from stdin (`-`) to avoid shell ARG_MAX limits on long Briefs
    args.push('-')

    return new Promise<string>((resolve, reject) => {
      const child = spawn(binPath, args, {
        cwd: ctx.workspaceDir,
        env: { ...process.env },
        stdio: ['pipe', 'pipe', 'pipe']
      })

      let lineRemainder = ''
      let lastAgentText = ''
      let stderrText = ''
      let jsonErrorMessage = ''

      const onAbort = (): void => {
        child.kill('SIGTERM')
        reject(new Error('用户已中止本次 Codex 任务'))
      }
      ctx.signal.addEventListener('abort', onAbort, { once: true })

      const handleJsonLine = (line: string): void => {
        const trimmed = line.trim()
        if (!trimmed) return
        try {
          const evt = JSON.parse(trimmed) as Record<string, unknown>
          const evtType = String(evt.type || '')

          if (evtType === 'thread.started') {
            ctx.emit({ type: 'status', message: 'Codex 会话已建立，正在读取项目上下文与规则…' })
          } else if (evtType === 'error' || evtType === 'turn.failed') {
            const errObj = (evt.error || evt) as Record<string, unknown>
            jsonErrorMessage = String(errObj.message || 'Codex 执行失败')
          } else if (evtType === 'item.started' || evtType === 'item.completed') {
            const item = (evt.item || {}) as Record<string, unknown>
            const itemType = String(item.type || '')
            if (itemType === 'reasoning' && typeof item.text === 'string') {
              ctx.emit({ type: 'thinking', delta: item.text })
            } else if (itemType === 'web_search' || itemType === 'command_execution') {
              const summary = String(item.query || item.command || itemType)
              ctx.emit({
                type: evtType === 'item.started' ? 'tool_call' : 'tool_result',
                toolName: itemType,
                summary
              })
            } else if (itemType === 'agent_message' && typeof item.text === 'string') {
              lastAgentText = item.text
              ctx.emit({ type: 'text_delta', delta: item.text })
            }
          }
        } catch {
          // ignore non-JSON log warnings
        }
      }

      child.stdout.on('data', (chunk: Buffer) => {
        lineRemainder += chunk.toString('utf-8')
        const lines = lineRemainder.split('\n')
        lineRemainder = lines.pop() || ''
        for (const line of lines) {
          handleJsonLine(line)
        }
      })

      child.stderr.on('data', (chunk: Buffer) => {
        stderrText += chunk.toString('utf-8')
      })

      child.on('error', (err) => {
        ctx.signal.removeEventListener('abort', onAbort)
        reject(new Error(`启动 Codex CLI 失败：${err.message}`))
      })

      child.on('close', (code) => {
        ctx.signal.removeEventListener('abort', onAbort)
        if (lineRemainder.trim()) {
          handleJsonLine(lineRemainder)
        }

        let fileOutput = ''
        if (fs.existsSync(outputFile)) {
          try {
            fileOutput = fs.readFileSync(outputFile, 'utf-8').trim()
            fs.unlinkSync(outputFile)
          } catch {
            // ignore
          }
        }

        const finalOutput = fileOutput || lastAgentText.trim()
        if (code === 0 && finalOutput) {
          resolve(finalOutput)
        } else {
          reject(
            new Error(
              `Codex 执行未返回有效结果 (code=${code ?? 'unknown'}): ${
                jsonErrorMessage || stderrText.trim() || '请确认本机 codex 已登录且网络畅通'
              }`
            )
          )
        }
      })

      child.stdin.write(combinedPrompt, 'utf-8')
      child.stdin.end()
    })
  }
}
