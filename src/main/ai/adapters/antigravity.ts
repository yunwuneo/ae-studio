import { execFile, spawn } from 'child_process'
import path from 'path'
import { promisify } from 'util'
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

const execFileAsync = promisify(execFile)
const CANDIDATE_BINARIES = ['agy', 'antigravity-acp', 'antigravity']
const EFFORT_ORDER: ReasoningEffort[] = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra']
const VALID_EFFORTS = new Set<ReasoningEffort>(EFFORT_ORDER)
const EFFORT_SUFFIX_RE =
  /\s*\((none|minimal|low|medium|med|high|xhigh|extra\s*high|extra|max|ultra)\)\s*$/i

function toEffort(val: unknown): ReasoningEffort | undefined {
  const s = String(val || '').trim().toLowerCase()
  if (s === 'med') return 'medium'
  if (s === 'extra' || s === 'extra high') return 'xhigh'
  return VALID_EFFORTS.has(s as ReasoningEffort) ? (s as ReasoningEffort) : undefined
}

function stripEffortSuffix(text: string): { base: string; effort?: ReasoningEffort } {
  const m = text.match(EFFORT_SUFFIX_RE)
  if (!m) return { base: text.trim() }
  const effort = toEffort(m[1])
  if (!effort) return { base: text.trim() }
  return { base: text.slice(0, m.index).trim(), effort }
}

function parseAcpSessionModels(sessionRes: Record<string, unknown>): {
  models: ProviderModelOption[]
  defaultModel?: string
  defaultEffort?: ReasoningEffort
} {
  const configOptions = Array.isArray(sessionRes.configOptions)
    ? (sessionRes.configOptions as Array<{
        id?: string
        category?: string
        currentValue?: string
        options?: Array<{ value?: string; name?: string }>
      }>)
    : []

  const effortConfig = configOptions.find((opt) =>
    /effort|thinking|reasoning/i.test(`${opt.id || ''} ${opt.category || ''}`)
  )
  const globalEfforts = (effortConfig?.options || [])
    .map((o) => toEffort(o.value || o.name))
    .filter((v): v is ReasoningEffort => Boolean(v))
  const globalDefaultEffort = toEffort(effortConfig?.currentValue)

  const modelsObj = sessionRes.models as
    | {
        currentModelId?: string
        availableModels?: Array<{ modelId?: string; name?: string }>
      }
    | undefined

  const rawList = Array.isArray(modelsObj?.availableModels)
    ? modelsObj!.availableModels
    : []

  const grouped = new Map<
    string,
    {
      id: string
      label: string
      isDefault: boolean
      defaultEffort?: ReasoningEffort
      efforts: Set<ReasoningEffort>
      effortModelIds: Partial<Record<ReasoningEffort, string>>
    }
  >()

  let resolvedDefaultModel: string | undefined
  let resolvedDefaultEffort: ReasoningEffort | undefined = globalDefaultEffort

  for (const item of rawList) {
    const rawId = String(item.modelId || '').trim()
    if (!rawId) continue
    const rawName = String(item.name || rawId).trim()
    const isCurrent = rawId === modelsObj?.currentModelId

    const fromName = stripEffortSuffix(rawName)
    const fromId = !fromName.effort ? stripEffortSuffix(rawId) : null
    const baseLabel = fromName.base || rawName
    const effort = fromName.effort || fromId?.effort
    const groupKey = baseLabel.toLowerCase()

    let entry = grouped.get(groupKey)
    if (!entry) {
      entry = {
        id: effort ? baseLabel : rawId,
        label: baseLabel,
        isDefault: false,
        defaultEffort: globalDefaultEffort,
        efforts: new Set<ReasoningEffort>(effort ? [] : globalEfforts),
        effortModelIds: {}
      }
      grouped.set(groupKey, entry)
    }

    if (effort) {
      entry.efforts.add(effort)
      entry.effortModelIds[effort] = rawId
      if (!entry.defaultEffort) entry.defaultEffort = effort
    }

    if (isCurrent) {
      entry.isDefault = true
      resolvedDefaultModel = entry.id
      if (effort) {
        entry.defaultEffort = effort
        resolvedDefaultEffort = effort
      }
    }
  }

  const models: ProviderModelOption[] = [...grouped.values()].map((entry) => {
    const sortedEfforts = [...entry.efforts].sort(
      (a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b)
    )
    const hasEffortMap = Object.keys(entry.effortModelIds).length > 0
    const resolvedEntryDefault =
      entry.defaultEffort && sortedEfforts.includes(entry.defaultEffort)
        ? entry.defaultEffort
        : sortedEfforts.includes('high')
          ? 'high'
          : sortedEfforts[0]
    return {
      id: entry.id,
      label: entry.label,
      isDefault: entry.isDefault,
      defaultEffort: resolvedEntryDefault,
      efforts: sortedEfforts,
      effortModelIds: hasEffortMap ? entry.effortModelIds : undefined
    }
  })

  return {
    models,
    defaultModel: resolvedDefaultModel || models[0]?.id,
    defaultEffort: resolvedDefaultEffort || models[0]?.defaultEffort
  }
}

async function probeAcpModels(
  binPath: string,
  extra: string[]
): Promise<{
  models: ProviderModelOption[]
  defaultModel?: string
  defaultEffort?: ReasoningEffort
}> {
  const baseName = path.basename(binPath).toLowerCase()
  const args = baseName.includes('acp')
    ? extra
    : extra.includes('acp')
      ? extra
      : ['acp', ...extra]

  return new Promise((resolve) => {
    const child = spawn(binPath, args, {
      cwd: process.cwd(),
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe']
    })

    let buf = ''
    let settled = false
    const finish = (result: {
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
      resolve(result)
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
          const msg = JSON.parse(trimmed) as JsonRpcMessage
          if (msg.id === 1 && !msg.error) {
            child.stdin.write(
              JSON.stringify({
                jsonrpc: '2.0',
                id: 2,
                method: 'session/new',
                params: { cwd: process.cwd(), mcpServers: [] }
              }) + '\n',
              'utf-8'
            )
          } else if (msg.id === 2) {
            if (msg.result) {
              finish(parseAcpSessionModels(msg.result))
            } else {
              finish({ models: [] })
            }
          }
        } catch {
          // ignore non-json lines
        }
      }
    })

    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: 1,
          clientInfo: { name: 'ae-studio', version: '0.1.0' },
          clientCapabilities: {}
        }
      }) + '\n',
      'utf-8'
    )
  })
}

async function probeCliModels(binPath: string): Promise<ProviderModelOption[]> {
  try {
    const { stdout } = await execFileAsync(binPath, ['models'], { timeout: 3500 })
    const lines = stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    const rawEntries: Array<{ modelId: string; name: string }> = []
    const seen = new Set<string>()
    for (const line of lines) {
      if (
        /^(fetching|error:|please sign in|usage:|flags:|available|warning:|i\d{4}|e\d{4})/i.test(
          line
        )
      ) {
        continue
      }
      const cleaned = line.replace(/^[\-*•\s]+/, '').trim()
      if (!cleaned || cleaned.length > 90) continue
      const match = cleaned.match(/^([a-zA-Z0-9._:/-]+)(?:\s+[-–—]\s*(.+))?$/)
      const id = match ? match[1] : cleaned
      const name = match?.[2]?.trim() || cleaned
      if (seen.has(id)) continue
      seen.add(id)
      rawEntries.push({ modelId: id, name })
    }
    if (rawEntries.length === 0) return []
    return parseAcpSessionModels({ models: { availableModels: rawEntries } }).models
  } catch {
    return []
  }
}

interface JsonRpcMessage {
  jsonrpc?: string
  id?: number | string
  method?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
  error?: { code?: number; message?: string }
}

export class AntigravityAdapter implements AIProviderAdapter {
  public readonly kind = 'local-antigravity' as const
  public readonly label = 'Google Antigravity (本地 Agent)'
  public readonly category = 'local-agent' as const

  public async detect(config: ProviderUserConfig): Promise<ProviderDetectionResult> {
    const binPath = await resolveBinaryPath(CANDIDATE_BINARIES, config.customBinaryPath)
    if (!binPath) {
      return {
        kind: this.kind,
        label: this.label,
        category: this.category,
        available: false,
        statusMessage: '未在 PATH 中检测到 agy / antigravity-acp，可在下方指定自定义路径'
      }
    }

    const version = await readBinaryVersion(binPath)
    const extra = splitArgs(config.extraArgs)
    const acpProbe = await probeAcpModels(binPath, extra)
    let models = acpProbe.models
    let defaultModel = acpProbe.defaultModel
    let defaultEffort = acpProbe.defaultEffort
    let modelSource: 'live' | 'fallback' = 'live'

    if (models.length === 0) {
      const cliModels = await probeCliModels(binPath)
      if (cliModels.length > 0) {
        models = cliModels
        defaultModel = cliModels[0].id
      } else {
        const fallback = PROVIDER_MODEL_CATALOG[this.kind]
        models = fallback.models
        defaultModel = fallback.defaultModel
        defaultEffort = fallback.defaultEffort
        modelSource = 'fallback'
      }
    }

    return {
      kind: this.kind,
      label: this.label,
      category: this.category,
      available: true,
      executablePath: binPath,
      version,
      models,
      defaultModel,
      defaultEffort,
      modelSource,
      statusMessage: version ? `已就绪 (${version})` : `已检测到 (${path.basename(binPath)})`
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
        message: '未检测到 agy / antigravity-acp 可执行文件，请先安装或填写自定义路径'
      }
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 18000)
    try {
      const res = await this.run({
        runId: `test-${Date.now()}`,
        capability: 'brief_decode',
        workspaceDir,
        assetsDir: workspaceDir,
        projectSlug: 'test',
        systemInstruction: '你是连接测试助手，请仅简短回复 OK。',
        prompt: '请回复 OK',
        config,
        signal: controller.signal,
        emit: () => undefined
      })
      clearTimeout(timeout)
      return {
        ok: true,
        latencyMs: Date.now() - started,
        message: `Antigravity 连接成功：${res.rawOutput.slice(0, 60)}`
      }
    } catch (err) {
      clearTimeout(timeout)
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : '连接测试失败'
      }
    }
  }

  public async run(ctx: AdapterRunContext): Promise<AdapterRunResult> {
    const binPath = await resolveBinaryPath(CANDIDATE_BINARIES, ctx.config.customBinaryPath)
    if (!binPath) {
      throw new Error('未找到本地 Google Antigravity 可执行文件')
    }

    const baseName = path.basename(binPath).toLowerCase()
    const extra = splitArgs(ctx.config.extraArgs)
    const preferAcp =
      baseName.includes('acp') ||
      extra.includes('acp') ||
      extra.includes('--acp') ||
      extra.length === 0

    if (preferAcp) {
      try {
        return await this.runViaAcp(binPath, extra, ctx)
      } catch (acpErr) {
        if (ctx.signal.aborted || baseName.includes('acp')) {
          throw acpErr
        }
        ctx.emit({
          type: 'status',
          message: `ACP 通道未就绪（${acpErr instanceof Error ? acpErr.message : ''}），切换为 agy -p 非交互模式…`
        })
      }
    }

    return this.runViaPrintCli(binPath, extra, ctx)
  }

  private async runViaAcp(
    binPath: string,
    extra: string[],
    ctx: AdapterRunContext
  ): Promise<AdapterRunResult> {
    const baseName = path.basename(binPath).toLowerCase()
    const args = baseName.includes('acp')
      ? extra
      : extra.includes('acp')
        ? extra
        : ['acp', ...extra]

    ctx.emit({
      type: 'status',
      message: `正在通过 ACP (JSON-RPC 2.0) 连接本机 Antigravity (${baseName})…`
    })

    return new Promise<AdapterRunResult>((resolve, reject) => {
      const child = spawn(binPath, args, {
        cwd: ctx.workspaceDir,
        env: { ...process.env },
        stdio: ['pipe', 'pipe', 'pipe']
      })

      let nextId = 1
      let lineBuf = ''
      let stderrText = ''
      let collectedText = ''
      let settled = false

      const pending = new Map<
        number,
        { resolve: (res: Record<string, unknown>) => void; reject: (err: Error) => void }
      >()

      const finish = (err?: Error): void => {
        if (settled) return
        settled = true
        ctx.signal.removeEventListener('abort', onAbort)
        try {
          child.kill('SIGTERM')
        } catch {
          // ignore
        }
        if (err) {
          reject(err)
        } else {
          resolve({ rawOutput: collectedText.trim() })
        }
      }

      const onAbort = (): void => {
        finish(new Error('用户已中止本次 Antigravity ACP 任务'))
      }
      ctx.signal.addEventListener('abort', onAbort, { once: true })

      const sendRequest = (
        method: string,
        params: Record<string, unknown>
      ): Promise<Record<string, unknown>> => {
        const id = nextId++
        const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'
        return new Promise((res, rej) => {
          pending.set(id, { resolve: res, reject: rej })
          child.stdin.write(payload, 'utf-8')
        })
      }

      const sendResponse = (id: number | string, result: Record<string, unknown>): void => {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n', 'utf-8')
      }

      const handleMessage = (msg: JsonRpcMessage): void => {
        // Response to our request
        if (typeof msg.id === 'number' && !msg.method && pending.has(msg.id)) {
          const waiter = pending.get(msg.id)!
          pending.delete(msg.id)
          if (msg.error) {
            waiter.reject(new Error(msg.error.message || `ACP error ${msg.error.code}`))
          } else {
            waiter.resolve(msg.result || {})
          }
          return
        }

        // Agent permission callback
        if (msg.method === 'session/request_permission' && msg.id !== undefined) {
          const options = Array.isArray(msg.params?.options)
            ? (msg.params?.options as Array<{ optionId?: string; kind?: string }>)
            : []
          const allowOpt =
            options.find((o) => o.kind === 'allow_once' || o.kind === 'allow_always') || options[0]
          sendResponse(msg.id, {
            outcome: allowOpt?.optionId
              ? { outcome: 'selected', optionId: allowOpt.optionId }
              : { outcome: 'cancelled' }
          })
          return
        }

        // Streaming update notification
        if (msg.method === 'session/update') {
          const update = (msg.params?.update || {}) as Record<string, unknown>
          const kind = String(update.sessionUpdate || '')
          const content = (update.content || {}) as Record<string, unknown>
          const text = typeof content.text === 'string' ? content.text : ''

          if (kind === 'agent_thought_chunk' && text) {
            ctx.emit({ type: 'thinking', delta: text })
          } else if (kind === 'agent_message_chunk' && text) {
            collectedText += text
            ctx.emit({ type: 'text_delta', delta: text })
          } else if (kind === 'tool_call') {
            ctx.emit({
              type: 'tool_call',
              toolName: String(update.title || update.kind || 'agent_tool'),
              summary: String(update.title || '调用外部研究/检索工具')
            })
          } else if (kind === 'tool_call_update' && update.status === 'completed') {
            ctx.emit({
              type: 'tool_result',
              toolName: String(update.title || 'agent_tool'),
              summary: `${String(update.title || '工具')}执行完成`
            })
          }
        }
      }

      child.stdout.on('data', (chunk: Buffer) => {
        lineBuf += chunk.toString('utf-8')
        const lines = lineBuf.split('\n')
        lineBuf = lines.pop() || ''
        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue
          try {
            handleMessage(JSON.parse(trimmed) as JsonRpcMessage)
          } catch {
            // ignore non-JSON log lines
          }
        }
      })

      child.stderr.on('data', (chunk: Buffer) => {
        stderrText += chunk.toString('utf-8')
      })

      child.on('error', (err) => {
        finish(new Error(`启动 Antigravity ACP 失败：${err.message}`))
      })

      child.on('close', (code) => {
        if (!settled) {
          if (collectedText.trim()) {
            finish()
          } else {
            finish(
              new Error(
                `Antigravity ACP 连接意外结束 (code=${code ?? 'unknown'}): ${stderrText.trim() || '请检查 agy 登录状态'}`
              )
            )
          }
        }
      })

      // Kick off ACP handshake + prompt
      void (async () => {
        try {
          await sendRequest('initialize', {
            protocolVersion: 1,
            clientInfo: { name: 'ae-studio', version: '0.1.0' },
            clientCapabilities: {}
          })
          const sessionRes = await sendRequest('session/new', {
            cwd: ctx.workspaceDir,
            mcpServers: []
          })
          const sessionId = String(sessionRes.sessionId || '')
          if (!sessionId) {
            throw new Error('ACP 未返回有效 sessionId')
          }

          // Best-effort apply model & reasoning effort when supported by local ACP server
          const parsedSession = parseAcpSessionModels(sessionRes)
          const modelsInfo = sessionRes.models as
            | { currentModelId?: string; availableModels?: Array<{ modelId?: string; name?: string }> }
            | undefined
          const avail = Array.isArray(modelsInfo?.availableModels)
            ? modelsInfo.availableModels
            : []

          const requestedModel =
            ctx.modelOverride && ctx.modelOverride !== 'auto'
              ? ctx.modelOverride
              : parsedSession.defaultModel

          if (requestedModel) {
            const baseReq = stripEffortSuffix(requestedModel).base.toLowerCase()
            const groupedMatch = parsedSession.models.find(
              (m) => m.id.toLowerCase() === baseReq || m.label.toLowerCase() === baseReq
            )
            const effortVariantId =
              ctx.reasoningEffort && groupedMatch?.effortModelIds?.[ctx.reasoningEffort]
            const fallbackMatch =
              avail.find((m) => m.modelId?.toLowerCase() === requestedModel.toLowerCase()) ||
              avail.find((m) =>
                stripEffortSuffix(String(m.name || m.modelId || '')).base.toLowerCase() === baseReq
              )
            const targetModelId =
              effortVariantId || fallbackMatch?.modelId || groupedMatch?.id || requestedModel

            const shouldSwitchModel =
              Boolean(ctx.modelOverride && ctx.modelOverride !== 'auto') ||
              (Boolean(effortVariantId) && targetModelId !== modelsInfo?.currentModelId)

            if (shouldSwitchModel && targetModelId) {
              try {
                await sendRequest('session/set_model', { sessionId, modelId: targetModelId })
              } catch {
                // Ignore if server uses default model or doesn't expose set_model
              }
            }
          }

          if (ctx.reasoningEffort) {
            const configOptions = Array.isArray(sessionRes.configOptions)
              ? (sessionRes.configOptions as Array<{
                  id?: string
                  category?: string
                  options?: Array<{ value?: string; name?: string }>
                }>)
              : []
            const effortOpt = configOptions.find((opt) =>
              /effort|thinking|reasoning/i.test(`${opt.id || ''} ${opt.category || ''}`)
            )
            if (effortOpt?.id) {
              const targetVal =
                effortOpt.options?.find(
                  (o) =>
                    o.value?.toLowerCase() === ctx.reasoningEffort ||
                    o.name?.toLowerCase().includes(ctx.reasoningEffort!)
                )?.value || ctx.reasoningEffort
              try {
                await sendRequest('session/set_config_option', {
                  sessionId,
                  configId: effortOpt.id,
                  value: targetVal
                })
              } catch {
                // Ignore if config option not supported
              }
            }
          }

          ctx.emit({
            type: 'status',
            message: 'Antigravity ACP 会话已就绪，正在执行客策推演与检索…'
          })

          let nextPromptText: string | null = `${ctx.systemInstruction}\n\n${ctx.prompt}`
          let turnIndex = 0
          let lastNonEmptyText = ''

          while (nextPromptText !== null) {
            collectedText = ''
            const promptRes = await sendRequest('session/prompt', {
              sessionId,
              prompt: [{ type: 'text', text: nextPromptText }]
            })

            if (!collectedText.trim() && typeof promptRes.text === 'string') {
              collectedText = promptRes.text
            }
            const turnOutput = collectedText.trim()
            if (turnOutput) {
              lastNonEmptyText = turnOutput
            }

            if (!ctx.continueTurn) {
              break
            }
            nextPromptText = await ctx.continueTurn(turnOutput, turnIndex)
            turnIndex += 1
          }

          collectedText = collectedText.trim() || lastNonEmptyText
          if (!collectedText.trim()) {
            throw new Error('Antigravity ACP 未返回文本内容')
          }
          finish()
        } catch (err) {
          finish(err instanceof Error ? err : new Error('ACP 会话执行失败'))
        }
      })()
    })
  }

  private async runViaPrintCli(
    binPath: string,
    extra: string[],
    ctx: AdapterRunContext
  ): Promise<AdapterRunResult> {
    ctx.emit({
      type: 'status',
      message: `正在通过非交互 CLI 调用 Antigravity (${path.basename(binPath)} -p)…`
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
              .map((m) => `${m.role === 'user' ? '【用户/系统反馈】' : '【你的上一轮输出】'}\n${m.content}`)
              .join('\n\n')
      const combinedPrompt = `${ctx.systemInstruction}\n\n${conversationBody}`
      const turnOutput = await this.runSinglePrintCli(binPath, extra, combinedPrompt, ctx)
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

  private async runSinglePrintCli(
    binPath: string,
    extra: string[],
    combinedPrompt: string,
    ctx: AdapterRunContext
  ): Promise<string> {
    const filteredExtra = extra.filter((a) => a !== 'acp' && a !== '--acp')
    const modelArgs =
      ctx.modelOverride && ctx.modelOverride !== 'auto' && !filteredExtra.includes('--model')
        ? ['--model', ctx.modelOverride]
        : []
    const effortArgs =
      ctx.reasoningEffort && !filteredExtra.includes('--effort')
        ? ['--effort', ctx.reasoningEffort === 'ultra' ? 'max' : ctx.reasoningEffort]
        : []
    const args = [...filteredExtra, ...modelArgs, ...effortArgs, '-p', combinedPrompt]

    return new Promise<string>((resolve, reject) => {
      const child = spawn(binPath, args, {
        cwd: ctx.workspaceDir,
        env: { ...process.env },
        stdio: ['ignore', 'pipe', 'pipe']
      })

      let stdoutBuffer = ''
      let stderrBuffer = ''

      const onAbort = (): void => {
        child.kill('SIGTERM')
        reject(new Error('用户已中止本次 Antigravity 任务'))
      }
      ctx.signal.addEventListener('abort', onAbort, { once: true })

      child.stdout.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf-8')
        stdoutBuffer += text
        ctx.emit({ type: 'text_delta', delta: text })
      })

      child.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf-8')
        stderrBuffer += text
        if (text.trim()) {
          ctx.emit({ type: 'thinking', delta: text.trim() })
        }
      })

      child.on('error', (err) => {
        ctx.signal.removeEventListener('abort', onAbort)
        reject(new Error(`启动 Antigravity CLI 失败：${err.message}`))
      })

      child.on('close', (code) => {
        ctx.signal.removeEventListener('abort', onAbort)
        if (code === 0 && stdoutBuffer.trim()) {
          resolve(stdoutBuffer.trim())
        } else {
          reject(
            new Error(
              `Antigravity 退出异常 (code=${code ?? 'unknown'}): ${stderrBuffer.trim() || '未返回有效输出'}`
            )
          )
        }
      })
    })
  }
}
