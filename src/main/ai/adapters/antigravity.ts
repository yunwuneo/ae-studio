import { spawn } from 'child_process'
import path from 'path'
import type {
  ProviderDetectionResult,
  ProviderTestResult,
  ProviderUserConfig
} from '../../../shared/types'
import {
  readBinaryVersion,
  resolveBinaryPath,
  splitArgs,
  type AIProviderAdapter,
  type AdapterRunContext,
  type AdapterRunResult
} from '../types'

const CANDIDATE_BINARIES = ['agy', 'antigravity-acp', 'antigravity']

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
    return {
      kind: this.kind,
      label: this.label,
      category: this.category,
      available: true,
      executablePath: binPath,
      version,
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

          ctx.emit({
            type: 'status',
            message: 'Antigravity ACP 会话已就绪，正在执行客策推演与检索…'
          })

          const promptRes = await sendRequest('session/prompt', {
            sessionId,
            prompt: [{ type: 'text', text: `${ctx.systemInstruction}\n\n${ctx.prompt}` }]
          })

          if (!collectedText.trim() && typeof promptRes.text === 'string') {
            collectedText = promptRes.text
          }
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

    const combinedPrompt = `${ctx.systemInstruction}\n\n${ctx.prompt}`
    const filteredExtra = extra.filter((a) => a !== 'acp' && a !== '--acp')
    const args = [...filteredExtra, '-p', combinedPrompt]

    return new Promise<AdapterRunResult>((resolve, reject) => {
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
          resolve({ rawOutput: stdoutBuffer.trim() })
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
