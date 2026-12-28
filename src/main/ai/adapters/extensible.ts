import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { PROVIDER_MODEL_CATALOG } from '../../../shared/presets'
import type {
  AIProviderKind,
  ProviderDetectionResult,
  ProviderModelOption,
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

export class ExtensibleCliAdapter implements AIProviderAdapter {
  public readonly category = 'local-agent' as const
  private readonly binaries: string[]

  constructor(
    public readonly kind: Extract<AIProviderKind, 'local-claude-code' | 'local-kimi-code'>,
    public readonly label: string,
    binaries: string[]
  ) {
    this.binaries = binaries
  }

  public async detect(config: ProviderUserConfig): Promise<ProviderDetectionResult> {
    const binPath = await resolveBinaryPath(this.binaries, config.customBinaryPath)
    if (!binPath) {
      return {
        kind: this.kind,
        label: this.label,
        category: this.category,
        available: false,
        statusMessage: `未检测到本机 ${this.binaries[0]} CLI（已预留标准适配器接口）`
      }
    }
    const version = await readBinaryVersion(binPath)
    const fallback = PROVIDER_MODEL_CATALOG[this.kind]
    return {
      kind: this.kind,
      label: this.label,
      category: this.category,
      available: true,
      executablePath: binPath,
      version,
      models: fallback.models,
      defaultModel: fallback.defaultModel,
      defaultEffort: fallback.defaultEffort,
      modelSource: 'fallback',
      statusMessage: version ? `已就绪 (${version})` : '已检测到可执行文件'
    }
  }

  public async testConnection(
    config: ProviderUserConfig,
    workspaceDir: string
  ): Promise<ProviderTestResult> {
    const started = Date.now()
    const binPath = await resolveBinaryPath(this.binaries, config.customBinaryPath)
    if (!binPath) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: `未检测到 ${this.binaries[0]} CLI`
      }
    }
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 20000)
    try {
      const res = await this.run({
        runId: `test-${Date.now()}`,
        capability: 'brief_decode',
        workspaceDir,
        assetsDir: workspaceDir,
        projectSlug: 'test',
        systemInstruction: '仅回复 OK',
        prompt: 'OK',
        config,
        signal: ctrl.signal,
        emit: () => undefined
      })
      clearTimeout(timer)
      return {
        ok: true,
        latencyMs: Date.now() - started,
        message: `${this.label} 连通成功：${res.rawOutput.slice(0, 50)}`
      }
    } catch (err) {
      clearTimeout(timer)
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : '连接测试失败'
      }
    }
  }

  public async run(ctx: AdapterRunContext): Promise<AdapterRunResult> {
    const binPath = await resolveBinaryPath(this.binaries, ctx.config.customBinaryPath)
    if (!binPath) {
      throw new Error(`未找到本机 ${this.label}`)
    }
    ctx.emit({ type: 'status', message: `正在调用本机 ${this.label}…` })

    const transcript: Array<{ role: 'user' | 'assistant'; content: string }> = [
      { role: 'user', content: ctx.prompt }
    ]
    let turnIndex = 0
    let lastOutput = ''

    while (true) {
      const body =
        transcript.length === 1
          ? transcript[0].content
          : transcript
              .map((m) => `${m.role === 'user' ? '【用户/工具执行反馈】' : '【你的上一轮输出】'}\n${m.content}`)
              .join('\n\n')
      const turnOutput = await this.runSingleTurn(binPath, `${ctx.systemInstruction}\n\n${body}`, ctx)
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

  private async runSingleTurn(
    binPath: string,
    prompt: string,
    ctx: AdapterRunContext
  ): Promise<string> {
    const extra = splitArgs(ctx.config.extraArgs)
    const modelArgs =
      ctx.modelOverride && ctx.modelOverride !== 'auto' && !extra.includes('--model')
        ? ['--model', ctx.modelOverride]
        : []
    const args = extra.length > 0 ? [...extra, ...modelArgs, prompt] : [...modelArgs, '-p', prompt]

    return new Promise<string>((resolve, reject) => {
      const child = spawn(binPath, args, {
        cwd: ctx.workspaceDir,
        stdio: ['ignore', 'pipe', 'pipe']
      })

      let out = ''
      let errText = ''

      const onAbort = (): void => {
        child.kill('SIGTERM')
        reject(new Error('任务已中止'))
      }
      ctx.signal.addEventListener('abort', onAbort, { once: true })

      child.stdout.on('data', (c: Buffer) => {
        const t = c.toString('utf-8')
        out += t
        ctx.emit({ type: 'text_delta', delta: t })
      })
      child.stderr.on('data', (c: Buffer) => {
        errText += c.toString('utf-8')
      })
      child.on('error', (err) => {
        ctx.signal.removeEventListener('abort', onAbort)
        reject(err)
      })
      child.on('close', (code) => {
        ctx.signal.removeEventListener('abort', onAbort)
        if (code === 0 && out.trim()) {
          resolve(out.trim())
        } else {
          reject(new Error(`${this.label} 退出异常 (${code}): ${errText.trim()}`))
        }
      })
    })
  }
}

export class DirectOpenAICompatAdapter implements AIProviderAdapter {
  public readonly category = 'api' as const

  constructor(
    public readonly kind: Extract<
      AIProviderKind,
      'api-openai-compat' | 'api-anthropic' | 'api-gemini' | 'api-image'
    >,
    public readonly label: string
  ) {}

  public async detect(config: ProviderUserConfig): Promise<ProviderDetectionResult> {
    const hasKey = Boolean(config.apiKey && config.apiKey.trim().length > 4)
    const available = hasKey && config.enabled
    const fallback = PROVIDER_MODEL_CATALOG[this.kind]

    if (!available) {
      return {
        kind: this.kind,
        label: this.label,
        category: this.category,
        available: false,
        statusMessage: hasKey ? '已填写 Key（未启用）' : '未配置 API Key'
      }
    }

    const liveModels = await this.fetchLiveModels(config)
    const models = liveModels.length > 0 ? liveModels : fallback.models
    return {
      kind: this.kind,
      label: this.label,
      category: this.category,
      available: true,
      models,
      defaultModel: config.defaultModel || models[0]?.id || fallback.defaultModel,
      defaultEffort: fallback.defaultEffort,
      modelSource: liveModels.length > 0 ? 'live' : 'fallback',
      statusMessage: `API 已就绪 (${config.defaultModel || models[0]?.id || '默认模型'})`
    }
  }

  private async fetchLiveModels(config: ProviderUserConfig): Promise<ProviderModelOption[]> {
    const apiKey = config.apiKey?.trim()
    if (!apiKey) return []
    const baseUrl = (config.baseUrl || '').replace(/\/+$/, '')
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 3200)

    try {
      if (this.kind === 'api-gemini') {
        const root = baseUrl || 'https://generativelanguage.googleapis.com'
        const resp = await fetch(
          `${root}/v1beta/models?key=${encodeURIComponent(apiKey)}`,
          { signal: ctrl.signal }
        )
        if (!resp.ok) return []
        const data = (await resp.json()) as {
          models?: Array<{ name?: string; displayName?: string; supportedGenerationMethods?: string[] }>
        }
        return (data.models || [])
          .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
          .slice(0, 20)
          .map((m) => {
            const id = String(m.name || '').replace(/^models\//, '')
            return { id, label: String(m.displayName || id) }
          })
          .filter((m) => Boolean(m.id))
      }

      if (this.kind === 'api-anthropic') {
        const root = baseUrl || 'https://api.anthropic.com'
        const resp = await fetch(`${root}/v1/models`, {
          headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
          signal: ctrl.signal
        })
        if (!resp.ok) return []
        const data = (await resp.json()) as {
          data?: Array<{ id?: string; display_name?: string }>
        }
        return (data.data || [])
          .slice(0, 20)
          .map((m) => ({
            id: String(m.id || ''),
            label: String(m.display_name || m.id || '')
          }))
          .filter((m) => Boolean(m.id))
      }

      const root = baseUrl || 'https://api.openai.com/v1'
      const resp = await fetch(`${root}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: ctrl.signal
      })
      if (!resp.ok) return []
      const data = (await resp.json()) as { data?: Array<{ id?: string }> }
      return (data.data || [])
        .map((m) => String(m.id || ''))
        .filter(
          (id) =>
            Boolean(id) &&
            !/embedding|whisper|tts|moderation|dall-e|audio|transcribe/i.test(id)
        )
        .slice(0, 25)
        .map((id) => ({ id, label: id }))
    } catch {
      return []
    } finally {
      clearTimeout(timer)
    }
  }

  public async testConnection(
    config: ProviderUserConfig,
    workspaceDir: string
  ): Promise<ProviderTestResult> {
    const started = Date.now()
    if (!config.apiKey?.trim()) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: '请先填写 API Key'
      }
    }

    if (this.kind === 'api-image') {
      const baseUrl = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
      try {
        const resp = await fetch(`${baseUrl}/models`, {
          headers: { Authorization: `Bearer ${config.apiKey.trim()}` }
        })
        return {
          ok: resp.ok || resp.status === 404,
          latencyMs: Date.now() - started,
          message: resp.ok
            ? `生图端点鉴权有效 (${baseUrl})`
            : `端点响应状态 ${resp.status}（请确认 Base URL 与 Key）`
        }
      } catch (err) {
        return {
          ok: false,
          latencyMs: Date.now() - started,
          message: err instanceof Error ? err.message : '网络请求失败'
        }
      }
    }

    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 15000)
    try {
      const res = await this.run({
        runId: `test-${Date.now()}`,
        capability: 'brief_decode',
        workspaceDir,
        assetsDir: workspaceDir,
        projectSlug: 'test',
        systemInstruction: '仅回复 API_OK',
        prompt: '请回复 API_OK',
        config,
        signal: ctrl.signal,
        emit: () => undefined
      })
      clearTimeout(timer)
      return {
        ok: true,
        latencyMs: Date.now() - started,
        message: `API 连通成功：${res.rawOutput.slice(0, 60)}`
      }
    } catch (err) {
      clearTimeout(timer)
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : 'API 连接失败'
      }
    }
  }

  public async run(ctx: AdapterRunContext): Promise<AdapterRunResult> {
    if (!ctx.config.apiKey?.trim()) {
      throw new Error(`${this.label} 未配置 API Key`)
    }

    const baseUrl = (ctx.config.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
    const resolvedOverride =
      ctx.modelOverride && ctx.modelOverride !== 'auto' ? ctx.modelOverride : undefined
    const model = resolvedOverride || ctx.config.defaultModel || 'gpt-4.1'

    if (this.kind === 'api-image' || ctx.capability === 'visual_generate') {
      ctx.emit({
        type: 'tool_call',
        toolName: 'image_generation',
        summary: `正在调用生图模型 ${model} 生成空间概念氛围图…`
      })
      const resp = await fetch(`${baseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ctx.config.apiKey.trim()}`
        },
        body: JSON.stringify({
          model: ctx.modelOverride || ctx.config.defaultModel || 'gpt-image-1',
          prompt: ctx.prompt,
          size: '1536x1024',
          n: 1
        }),
        signal: ctx.signal
      })

      if (!resp.ok) {
        throw new Error(`生图 API 调用失败 (${resp.status}): ${await resp.text()}`)
      }

      const payload = (await resp.json()) as {
        data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>
      }
      const first = payload.data?.[0]
      if (!first) {
        throw new Error('生图 API 未返回图片数据')
      }

      fs.mkdirSync(ctx.assetsDir, { recursive: true })
      const fileName = `concept-${Date.now()}.png`
      const outPath = path.join(ctx.assetsDir, fileName)

      if (first.b64_json) {
        fs.writeFileSync(outPath, Buffer.from(first.b64_json, 'base64'))
      } else if (first.url) {
        const imgResp = await fetch(first.url, { signal: ctx.signal })
        if (!imgResp.ok) throw new Error('下载生成图片失败')
        fs.writeFileSync(outPath, Buffer.from(await imgResp.arrayBuffer()))
      } else {
        throw new Error('生图返回既不含 b64_json 也不含 url')
      }

      ctx.emit({
        type: 'tool_result',
        toolName: 'image_generation',
        summary: `概念氛围图已生成并保存至本地资源目录 (${fileName})`
      })

      return {
        rawOutput: first.revised_prompt || ctx.prompt,
        generatedImagePath: outPath,
        generatedAssetUrl: `ae-asset://local/${encodeURIComponent(ctx.projectSlug)}/${encodeURIComponent(fileName)}`
      }
    }

    ctx.emit({ type: 'status', message: `正在调用 ${this.label} (${model})…` })

    const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [
      { role: 'user', content: ctx.prompt }
    ]
    let turnIndex = 0
    let lastText = ''

    while (true) {
      let text = ''
      if (this.kind === 'api-anthropic') {
        const resp = await fetch(`${baseUrl}/v1/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': ctx.config.apiKey.trim(),
            'anthropic-version': '2023-06-01'
          },
          body: JSON.stringify({
            model,
            max_tokens: 4096,
            system: ctx.systemInstruction,
            messages
          }),
          signal: ctx.signal
        })
        if (!resp.ok) {
          throw new Error(`Anthropic API 请求失败 (${resp.status}): ${await resp.text()}`)
        }
        const data = (await resp.json()) as { content?: Array<{ text?: string }> }
        text = data.content?.map((c) => c.text || '').join('\n') || ''
      } else if (this.kind === 'api-gemini') {
        const url = `${baseUrl}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          ctx.config.apiKey.trim()
        )}`
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: ctx.systemInstruction }] },
            contents: messages.map((m) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }]
            }))
          }),
          signal: ctx.signal
        })
        if (!resp.ok) {
          throw new Error(`Gemini API 请求失败 (${resp.status}): ${await resp.text()}`)
        }
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
        }
        text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || ''
      } else {
        const resp = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ctx.config.apiKey.trim()}`
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'system', content: ctx.systemInstruction }, ...messages],
            temperature: 0.7
          }),
          signal: ctx.signal
        })

        if (!resp.ok) {
          throw new Error(`API 请求失败 (${resp.status}): ${await resp.text()}`)
        }

        const data = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>
        }
        text = data.choices?.[0]?.message?.content || ''
      }

      lastText = text
      ctx.emit({ type: 'text_delta', delta: text })

      if (!ctx.continueTurn) break
      const nextPrompt = await ctx.continueTurn(text, turnIndex)
      turnIndex += 1
      if (nextPrompt === null) break
      messages.push({ role: 'assistant', content: text })
      messages.push({ role: 'user', content: nextPrompt })
    }

    return { rawOutput: lastText }
  }
}
