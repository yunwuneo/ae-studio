import React, { useState } from 'react'
import { Check, CheckSquare, Copy, Square } from 'lucide-react'

type ColumnAlign = 'left' | 'center' | 'right'

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function splitTableRow(line: string): string[] {
  let raw = line.trim()
  if (raw.startsWith('|')) raw = raw.slice(1)
  if (raw.endsWith('|') && !raw.endsWith('\\|')) raw = raw.slice(0, -1)

  const cells: string[] = []
  let current = ''
  let inCode = false

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (ch === '\\' && raw[i + 1] === '|' && !inCode) {
      current += '|'
      i += 1
      continue
    }
    if (ch === '`') {
      inCode = !inCode
      current += ch
      continue
    }
    if (ch === '|' && !inCode) {
      cells.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  cells.push(current.trim())
  return cells
}

function parseTableSeparator(line: string): ColumnAlign[] | null {
  const trimmed = line.trim()
  if (!trimmed.includes('-')) return null
  if (!/^\|?[\s:|\-]+\|?$/.test(trimmed)) return null

  const parts = splitTableRow(trimmed)
  if (parts.length === 0) return null

  const alignments: ColumnAlign[] = []
  for (const part of parts) {
    const cell = part.trim()
    if (!/^:?-{1,}:?$/.test(cell)) return null
    const left = cell.startsWith(':')
    const right = cell.endsWith(':')
    if (left && right) alignments.push('center')
    else if (right) alignments.push('right')
    else alignments.push('left')
  }
  return alignments
}

function isTableStart(lines: string[], idx: number): boolean {
  if (idx + 1 >= lines.length) return false
  const header = lines[idx].trim()
  const sep = lines[idx + 1].trim()
  if (!header.includes('|') || !sep.includes('-')) return false
  const aligns = parseTableSeparator(sep)
  if (!aligns) return false
  const headers = splitTableRow(header)
  return headers.length >= 1 && aligns.length >= 1
}

function isHorizontalRule(line: string): boolean {
  const trimmed = line.trim()
  return /^(?:[-]{3,}|[*]{3,}|[_]{3,})$/.test(trimmed.replace(/\s+/g, ''))
}

function isBlockBoundary(lines: string[], idx: number): boolean {
  const line = lines[idx]
  const trimmed = line.trim()
  if (!trimmed) return true
  if (/^#{1,6}\s+/.test(trimmed)) return true
  if (/^(?:```|~~~)/.test(trimmed)) return true
  if (trimmed.startsWith('>')) return true
  if (isHorizontalRule(trimmed)) return true
  if (isTableStart(lines, idx)) return true
  if (/^[-*+]\s+/.test(trimmed)) return true
  if (/^\d+\.\s+/.test(trimmed)) return true
  return false
}

const INLINE_TOKEN_SOURCE =
  '(`[^`\\n]+`|<br\\s*\\/?>|\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)|\\*\\*\\*([^*\\n]+)\\*\\*\\*|\\*\\*([^*\\n]+)\\*\\*|__([^_\\n]+)__|~~([^~\\n]+)~~|\\*([^*\\n]+)\\*)'

function renderInline(text: string, keyPrefix = 'in'): React.ReactNode[] {
  const result: React.ReactNode[] = []
  let lastIndex = 0
  let tokenIdx = 0

  const tokenRe = new RegExp(INLINE_TOKEN_SOURCE, 'gi')
  let match: RegExpExecArray | null

  while ((match = tokenRe.exec(text)) !== null) {
    const matchEnd = tokenRe.lastIndex
    if (match.index > lastIndex) {
      result.push(text.slice(lastIndex, match.index))
    }

    const full = match[0]
    const key = `${keyPrefix}-${tokenIdx++}`

    if (full.startsWith('`') && full.endsWith('`')) {
      result.push(
        <code
          key={key}
          className="px-1 py-px rounded bg-black/[0.055] dark:bg-white/[0.09] font-mono text-[11.5px] text-zinc-800 dark:text-zinc-200"
        >
          {full.slice(1, -1)}
        </code>
      )
    } else if (/^<br\s*\/?>$/i.test(full)) {
      result.push(<br key={key} />)
    } else if (match[2] !== undefined && match[3] !== undefined) {
      const label = match[2]
      const href = match[3]
      if (isSafeHttpUrl(href)) {
        result.push(
          <button
            key={key}
            type="button"
            onClick={() => void window.aeStudio.openExternal(href)}
            title={href}
            className="text-[#225d4e] dark:text-emerald-300 underline decoration-[#225d4e]/35 hover:decoration-current underline-offset-2 cursor-pointer"
          >
            {renderInline(label, `${key}-l`)}
          </button>
        )
      } else {
        result.push(<React.Fragment key={key}>{label}</React.Fragment>)
      }
    } else if (match[4] !== undefined) {
      result.push(
        <strong key={key} className="font-semibold italic text-zinc-900 dark:text-zinc-50">
          {renderInline(match[4], `${key}-bi`)}
        </strong>
      )
    } else if (match[5] !== undefined || match[6] !== undefined) {
      const inner = match[5] ?? match[6]
      result.push(
        <strong key={key} className="font-semibold text-zinc-900 dark:text-zinc-50">
          {renderInline(inner, `${key}-b`)}
        </strong>
      )
    } else if (match[7] !== undefined) {
      result.push(
        <del key={key} className="opacity-65 line-through">
          {renderInline(match[7], `${key}-s`)}
        </del>
      )
    } else if (match[8] !== undefined) {
      result.push(
        <em key={key} className="italic">
          {renderInline(match[8], `${key}-i`)}
        </em>
      )
    } else {
      result.push(full)
    }

    lastIndex = matchEnd
  }

  if (lastIndex < text.length) {
    result.push(text.slice(lastIndex))
  }

  return result
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false)

  const handleCopy = (): void => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    })
  }

  return (
    <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-[#141518] overflow-hidden">
      <div className="h-7 px-3 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between text-[11px] text-zinc-400">
        <span className="font-mono lowercase">{language || 'text'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-[#225d4e] dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? '已复制' : '复制'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12px] leading-relaxed font-mono text-zinc-800 dark:text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  )
}

interface ParsedListItem {
  indent: number
  ordered: boolean
  checked?: boolean
  text: string
}

function parseListLine(line: string): ParsedListItem | null {
  const mUnordered = line.match(/^(\s*)[-*+]\s+(.*)$/)
  if (mUnordered) {
    const indent = mUnordered[1].replace(/\t/g, '  ').length
    const body = mUnordered[2]
    const mTask = body.match(/^\[([ xX])\]\s+(.*)$/)
    if (mTask) {
      return {
        indent,
        ordered: false,
        checked: mTask[1].toLowerCase() === 'x',
        text: mTask[2]
      }
    }
    return { indent, ordered: false, text: body }
  }

  const mOrdered = line.match(/^(\s*)\d+\.\s+(.*)$/)
  if (mOrdered) {
    return {
      indent: mOrdered[1].replace(/\t/g, '  ').length,
      ordered: true,
      text: mOrdered[2]
    }
  }
  return null
}

function renderListItems(items: ParsedListItem[], keyPrefix: string): React.ReactNode {
  if (items.length === 0) return null
  const baseIndent = items[0].indent
  const isOrdered = items[0].ordered
  const hasTasks = items.some((it) => it.indent === baseIndent && it.checked !== undefined)

  const grouped: Array<{ item: ParsedListItem; children: ParsedListItem[] }> = []
  for (const item of items) {
    if (item.indent <= baseIndent || grouped.length === 0) {
      grouped.push({ item, children: [] })
    } else {
      grouped[grouped.length - 1].children.push(item)
    }
  }

  const ListTag = isOrdered ? 'ol' : 'ul'
  const listClass = hasTasks
    ? 'space-y-1.5 pl-0 list-none'
    : isOrdered
      ? 'space-y-1.5 pl-5 list-decimal'
      : 'space-y-1.5 pl-5 list-disc'

  return (
    <ListTag className={listClass}>
      {grouped.map(({ item, children }, idx) => (
        <li key={`${keyPrefix}-${idx}`} className="leading-[1.7] space-y-1">
          {item.checked !== undefined ? (
            <div className="flex items-start gap-2">
              {item.checked ? (
                <CheckSquare className="w-3.5 h-3.5 mt-1 shrink-0 text-[#225d4e] dark:text-emerald-400" />
              ) : (
                <Square className="w-3.5 h-3.5 mt-1 shrink-0 text-zinc-400" />
              )}
              <span className={item.checked ? 'line-through opacity-65' : ''}>
                {renderInline(item.text, `${keyPrefix}-${idx}-t`)}
              </span>
            </div>
          ) : (
            <div>{renderInline(item.text, `${keyPrefix}-${idx}`)}</div>
          )}
          {children.length > 0 && (
            <div className="pt-0.5">{renderListItems(children, `${keyPrefix}-${idx}-c`)}</div>
          )}
        </li>
      ))}
    </ListTag>
  )
}

function alignClass(align: ColumnAlign | undefined): string {
  if (align === 'right') return 'text-right'
  if (align === 'center') return 'text-center'
  return 'text-left'
}

function parseBlocks(content: string, keyPrefix = 'md'): React.ReactNode[] {
  const lines = content.replace(/\r\n?/g, '\n').split('\n')
  const blocks: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // 1. Fenced code block (``` or ~~~)
    const fenceMatch = trimmed.match(/^(```+|~~~+)\s*([a-zA-Z0-9_-]*)\s*$/)
    if (fenceMatch) {
      const fenceMarker = fenceMatch[1][0]
      const fenceLen = fenceMatch[1].length
      const language = fenceMatch[2] || ''
      const codeLines: string[] = []
      i += 1
      while (i < lines.length) {
        const closeLine = lines[i].trim()
        if (
          closeLine.startsWith(fenceMarker.repeat(fenceLen)) &&
          new RegExp(`^${fenceMarker}{${fenceLen},}\\s*$`).test(closeLine)
        ) {
          i += 1
          break
        }
        codeLines.push(lines[i])
        i += 1
      }
      blocks.push(
        <CodeBlock key={`${keyPrefix}-code-${i}`} language={language} code={codeLines.join('\n')} />
      )
      continue
    }

    // 2. Headings (# - ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      const headingText = headingMatch[2].replace(/\s+#+\s*$/, '')
      const cls =
        level === 1
          ? 'text-[16px] font-semibold text-zinc-900 dark:text-zinc-50 pt-2'
          : level === 2
            ? 'text-[14.5px] font-semibold text-zinc-900 dark:text-zinc-50 pt-2'
            : level === 3
              ? 'text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 pt-1.5'
              : 'text-[13px] font-medium text-zinc-800 dark:text-zinc-200 pt-1'
      blocks.push(
        <div key={`${keyPrefix}-h-${i}`} className={cls}>
          {renderInline(headingText, `${keyPrefix}-h-${i}`)}
        </div>
      )
      i += 1
      continue
    }

    // 3. Horizontal rule
    if (isHorizontalRule(trimmed)) {
      blocks.push(
        <hr
          key={`${keyPrefix}-hr-${i}`}
          className="border-0 border-t border-black/[0.08] dark:border-white/[0.09] my-2"
        />
      )
      i += 1
      continue
    }

    // 4. GFM Table
    if (isTableStart(lines, i)) {
      const headers = splitTableRow(lines[i])
      const aligns = parseTableSeparator(lines[i + 1]) || []
      const colCount = Math.max(headers.length, aligns.length)
      const rows: string[][] = []
      i += 2
      while (i < lines.length) {
        const rowLine = lines[i].trim()
        if (!rowLine || !rowLine.includes('|')) break
        if (isHorizontalRule(rowLine) || /^#{1,6}\s+/.test(rowLine)) break
        rows.push(splitTableRow(rowLine))
        i += 1
      }

      blocks.push(
        <div
          key={`${keyPrefix}-tbl-${i}`}
          className="overflow-x-auto rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#17181B]"
        >
          <table className="w-full text-left border-collapse text-[12.5px] tabular-nums">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/90 dark:bg-white/[0.03] text-[12px] text-zinc-500 dark:text-zinc-400">
                {Array.from({ length: colCount }).map((_, colIdx) => (
                  <th
                    key={colIdx}
                    className={`py-2 px-3 font-medium whitespace-nowrap ${alignClass(aligns[colIdx])}`}
                  >
                    {renderInline(headers[colIdx] || '', `${keyPrefix}-th-${i}-${colIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="align-top">
                  {Array.from({ length: colCount }).map((_, colIdx) => {
                    const cellText = row[colIdx] || ''
                    const keepSingleLine = colIdx === 0 && cellText.length <= 24 && !/<br/i.test(cellText)
                    return (
                      <td
                        key={colIdx}
                        className={`py-2.5 px-3 text-zinc-700 dark:text-zinc-200 leading-relaxed ${keepSingleLine ? 'whitespace-nowrap' : ''} ${alignClass(aligns[colIdx])}`}
                      >
                        {renderInline(cellText, `${keyPrefix}-td-${i}-${rowIdx}-${colIdx}`)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    // 5. Blockquote (supports nested markdown inside quotes)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i += 1
      }
      blocks.push(
        <blockquote
          key={`${keyPrefix}-q-${i}`}
          className="pl-3.5 py-0.5 border-l-2 border-[#225d4e]/45 dark:border-emerald-400/45 text-zinc-600 dark:text-zinc-300 space-y-2"
        >
          {parseBlocks(quoteLines.join('\n'), `${keyPrefix}-q-${i}`)}
        </blockquote>
      )
      continue
    }

    // 6. Ordered / Unordered / Task / Nested Lists
    if (parseListLine(line)) {
      const listItems: ParsedListItem[] = []
      while (i < lines.length) {
        const parsed = parseListLine(lines[i])
        if (parsed) {
          listItems.push(parsed)
          i += 1
          continue
        }
        // Continuation line indented under previous list item
        if (
          lines[i].trim() &&
          /^\s{2,}/.test(lines[i]) &&
          !isBlockBoundary(lines, i) &&
          listItems.length > 0
        ) {
          listItems[listItems.length - 1].text += `\n${lines[i].trim()}`
          i += 1
          continue
        }
        break
      }
      blocks.push(
        <React.Fragment key={`${keyPrefix}-list-${i}`}>
          {renderListItems(listItems, `${keyPrefix}-list-${i}`)}
        </React.Fragment>
      )
      continue
    }

    // 7. Paragraph (merge consecutive plain lines cleanly)
    const paraLines: string[] = []
    while (i < lines.length && !isBlockBoundary(lines, i)) {
      paraLines.push(lines[i])
      i += 1
    }
    if (paraLines.length > 0) {
      blocks.push(
        <p key={`${keyPrefix}-p-${i}`} className="leading-[1.7] whitespace-pre-wrap">
          {paraLines.map((pl, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <br />}
              {renderInline(pl, `${keyPrefix}-p-${i}-${idx}`)}
            </React.Fragment>
          ))}
        </p>
      )
    } else {
      i += 1
    }
  }

  return blocks
}

export const MarkdownProse: React.FC<{ content: string; className?: string }> = ({
  content,
  className = ''
}) => {
  return (
    <div
      className={`space-y-2.5 text-[13.5px] text-zinc-700 dark:text-zinc-200 tabular-nums break-words ${className}`}
    >
      {parseBlocks(content)}
    </div>
  )
}
