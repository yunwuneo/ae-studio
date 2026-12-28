import { z } from 'zod'

export interface ParsedToolCall {
  tool: string
  args: Record<string, unknown>
}

export interface ExtractedAgentActions {
  calls: ParsedToolCall[]
  cleanedText: string
  parseError?: string
}

const SingleCallSchema = z.object({
  tool: z.string().trim().min(1),
  args: z.record(z.string(), z.unknown()).optional().default({})
})

const ActionEnvelopeSchema = z.object({
  calls: z.array(SingleCallSchema).min(1).max(16)
})

const ACTION_FENCE_RE = /```(?:ae-actions|ae-tool-calls)\s*([\s\S]*?)```/gi
const JSON_FENCE_RE = /```(?:json)\s*([\s\S]*?)```/gi
const ACTION_FENCE_OPEN_RE = /```(?:ae-actions|ae-tool-calls)\b/i

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function parseActionPayload(jsonText: string): { calls?: ParsedToolCall[]; error?: string } {
  let raw: unknown
  try {
    raw = JSON.parse(jsonText.trim())
  } catch (err) {
    return {
      error: `工具调用 JSON 解析失败：${err instanceof Error ? err.message : '语法错误'}`
    }
  }

  // Accept either { calls: [...] } or a bare single call { tool: "...", args: {...} } or array [...]
  let normalized: unknown = raw
  if (Array.isArray(raw)) {
    normalized = { calls: raw }
  } else if (raw && typeof raw === 'object' && 'tool' in raw && !('calls' in raw)) {
    normalized = { calls: [raw] }
  }

  const parsed = ActionEnvelopeSchema.safeParse(normalized)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return {
      error: `工具调用结构校验失败：${issue ? `${issue.path.join('.')}: ${issue.message}` : '缺少 calls 数组'}`
    }
  }

  return { calls: parsed.data.calls }
}

export function stripAgentActionBlocks(rawText: string): string {
  return rawText.replace(ACTION_FENCE_RE, '').replace(/\n{3,}/g, '\n\n').trim()
}

export function extractAgentActionCalls(rawText: string): ExtractedAgentActions {
  const matches = [...rawText.matchAll(ACTION_FENCE_RE)]
  if (matches.length > 0) {
    const allCalls: ParsedToolCall[] = []
    for (const match of matches) {
      const parsed = parseActionPayload(match[1])
      if (parsed.error) {
        return {
          calls: [],
          cleanedText: stripAgentActionBlocks(rawText),
          parseError: parsed.error
        }
      }
      if (parsed.calls) {
        allCalls.push(...parsed.calls)
      }
    }
    return {
      calls: allCalls.slice(0, 16),
      cleanedText: stripAgentActionBlocks(rawText)
    }
  }

  // Tolerance: some models tag the fence ```json with { "calls": [ { "tool": ... } ] }
  const jsonMatches = [...rawText.matchAll(JSON_FENCE_RE)]
  for (const match of jsonMatches) {
    const body = match[1].trim()
    if (!body.includes('"calls"') || !body.includes('"tool"')) continue
    const parsed = parseActionPayload(body)
    if (parsed.calls && parsed.calls.length > 0) {
      const cleaned = rawText.replace(match[0], '').replace(/\n{3,}/g, '\n\n').trim()
      return { calls: parsed.calls.slice(0, 16), cleanedText: cleaned }
    }
  }

  // Tolerance: entire trimmed response is a raw JSON object with "calls" and "tool"
  const trimmed = rawText.trim()
  if (trimmed.startsWith('{') && trimmed.endsWith('}') && trimmed.includes('"calls"') && trimmed.includes('"tool"')) {
    const parsed = parseActionPayload(trimmed)
    if (parsed.calls && parsed.calls.length > 0) {
      return { calls: parsed.calls.slice(0, 16), cleanedText: '' }
    }
  }

  // Detect truncated/unclosed ae-actions fence so runtime can ask model to repair
  if (ACTION_FENCE_OPEN_RE.test(rawText)) {
    return {
      calls: [],
      cleanedText: rawText.replace(/```(?:ae-actions|ae-tool-calls)[\s\S]*$/i, '').trim(),
      parseError: 'ae-actions 代码块未正确闭合，请重新输出完整的 JSON 工具调用块'
    }
  }

  return { calls: [], cleanedText: rawText.trim() }
}

function getPathValue(root: unknown, dotPath: string): unknown {
  if (!dotPath) return root
  const parts = dotPath.split('.').filter(Boolean)
  let current: unknown = root
  for (const part of parts) {
    if (FORBIDDEN_KEYS.has(part)) return undefined
    if (current === null || current === undefined) return undefined
    if (Array.isArray(current)) {
      const idx = Number(part)
      if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) return undefined
      current = current[idx]
    } else if (typeof current === 'object') {
      const record = current as Record<string, unknown>
      if (!Object.prototype.hasOwnProperty.call(record, part)) return undefined
      current = record[part]
    } else {
      return undefined
    }
  }
  return current
}

const EXACT_REF_RE = /^\$(?:(last)|step\[(\d+)\])(?:\.([a-zA-Z0-9_.-]+))?$/
const INLINE_REF_RE = /\$(?:(last)|step\[(\d+)\])\.([a-zA-Z0-9_.-]+)/g

function lookupStepRef(
  isLast: boolean,
  indexStr: string | undefined,
  propPath: string | undefined,
  stepResults: unknown[]
): unknown {
  const idx = isLast ? stepResults.length - 1 : Number(indexStr)
  if (!Number.isInteger(idx) || idx < 0 || idx >= stepResults.length) return undefined
  return getPathValue(stepResults[idx], propPath || '')
}

export function resolveBatchReferences(value: unknown, stepResults: unknown[]): unknown {
  if (stepResults.length === 0) return value
  if (typeof value === 'string') {
    const exact = value.match(EXACT_REF_RE)
    if (exact) {
      const resolved = lookupStepRef(Boolean(exact[1]), exact[2], exact[3], stepResults)
      return resolved !== undefined ? resolved : value
    }
    if (value.includes('$last.') || value.includes('$step[')) {
      return value.replace(INLINE_REF_RE, (full, isLast, idxStr, propPath) => {
        const resolved = lookupStepRef(Boolean(isLast), idxStr, propPath, stepResults)
        return resolved !== undefined && (typeof resolved === 'string' || typeof resolved === 'number')
          ? String(resolved)
          : full
      })
    }
    return value
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveBatchReferences(item, stepResults))
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(k)) continue
      out[k] = resolveBatchReferences(v, stepResults)
    }
    return out
  }
  return value
}

/**
 * Filters streaming text deltas so raw ```ae-actions ... ``` blocks never flash in the UI.
 */
export class ActionBlockStreamFilter {
  private buffer = ''
  private inActionBlock = false
  private notifiedAction = false

  constructor(
    private readonly onVisibleDelta: (delta: string) => void,
    private readonly onActionBlockStart: () => void
  ) {}

  public push(chunk: string): void {
    if (!chunk) return
    this.buffer += chunk
    this.drain(false)
  }

  public flush(): void {
    this.drain(true)
  }

  private drain(isFinal: boolean): void {
    while (this.buffer.length > 0) {
      if (this.inActionBlock) {
        const closeIdx = this.buffer.indexOf('```')
        if (closeIdx >= 0) {
          this.buffer = this.buffer.slice(closeIdx + 3)
          this.inActionBlock = false
          continue
        }
        // Keep last 2 chars in case ``` splits across chunks
        if (!isFinal && this.buffer.length > 2) {
          this.buffer = this.buffer.slice(-2)
        } else if (isFinal) {
          this.buffer = ''
        }
        return
      }

      const fenceIdx = this.buffer.indexOf('```')
      if (fenceIdx === -1) {
        if (isFinal) {
          this.onVisibleDelta(this.buffer)
          this.buffer = ''
          return
        }
        // Hold up to 2 trailing backticks in case ``` spans chunks
        const trailingTicks = this.buffer.endsWith('``') ? 2 : this.buffer.endsWith('`') ? 1 : 0
        const safeLen = this.buffer.length - trailingTicks
        if (safeLen > 0) {
          this.onVisibleDelta(this.buffer.slice(0, safeLen))
          this.buffer = this.buffer.slice(safeLen)
        }
        return
      }

      // Emit everything before the ```
      if (fenceIdx > 0) {
        this.onVisibleDelta(this.buffer.slice(0, fenceIdx))
        this.buffer = this.buffer.slice(fenceIdx)
      }

      // Now buffer starts with ``` — wait until we know the fence language tag (newline or >= 18 chars)
      const nlIdx = this.buffer.indexOf('\n')
      if (nlIdx === -1 && !isFinal && this.buffer.length < 20) {
        return
      }

      const headerLine = nlIdx >= 0 ? this.buffer.slice(0, nlIdx) : this.buffer
      if (/^```(?:ae-actions|ae-tool-calls)\b/i.test(headerLine.trim())) {
        this.inActionBlock = true
        this.buffer = nlIdx >= 0 ? this.buffer.slice(nlIdx + 1) : ''
        if (!this.notifiedAction) {
          this.notifiedAction = true
          this.onActionBlockStart()
        }
        continue
      }

      // Normal markdown code fence (e.g. ```md / ```ts) — emit the opening ``` and continue
      this.onVisibleDelta('```')
      this.buffer = this.buffer.slice(3)
    }
  }
}
