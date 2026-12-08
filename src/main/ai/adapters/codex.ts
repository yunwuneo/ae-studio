import { spawn } from 'child_process'
import fs from 'fs'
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

const CANDIDATE_BINARIES = ['codex']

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
    return {
      kind: this.kind,
      label: this.label,
      category: this.category,
      available: true,
      executablePath: binPath,
      version,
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

    const ctxDir = path.join(ctx.workspaceDir, '.ae-context')
    fs.mkdirSync(ctxDir, { recursive: true })
    const outputFile = path.join(ctxDir, `codex-last-${ctx.runId}.txt`)
    const combinedPrompt = `${ctx.systemInstruction}\n\n${ctx.prompt}`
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

    if (ctx.modelOverride) {
      args.push('--model', ctx.modelOverride)
    }
    if (extra.length > 0) {
      args.push(...extra)
    }
    // Read prompt from stdin (`-`) to avoid shell ARG_MAX limits on long Briefs
    args.push('-')

    return new Promise<AdapterRunResult>((resolve, reject) => {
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
          resolve({ rawOutput: finalOutput })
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
