import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import ExcelJS from 'exceljs'
import type { LibraryAttachment } from '../../shared/types'

const ZIP_ENTRY_LIMIT = 4 * 1024 * 1024
const ZIP_TOTAL_LIMIT = 48 * 1024 * 1024
const PDF_STREAM_LIMIT = 2 * 1024 * 1024
const ZIP_MAX_ENTRIES = 2000
const PDF_MAX_STREAMS = 500
const spreadsheetXml = /^xl\/.*\.xml$/i
const wordTextEntry = /^word\/(?:document|header[^/]*)\.xml$/i
const slideTextEntry = /^ppt\/(?:slides\/slide|notesSlides\/notesSlide)\d+\.xml$/i

function readZipEntries(
  buf: Buffer,
  entryFilter?: (name: string) => boolean,
  validateOnly = false
): Map<string, Buffer> {
  const result = new Map<string, Buffer>()
  let eocdOffset = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50 && i + 22 + buf.readUInt16LE(i + 20) === buf.length) {
      eocdOffset = i
      break
    }
  }
  const badZip = () => new Error('ZIP 损坏或解压内容超出安全限制')
  if (eocdOffset < 0) throw badZip()

  const cdEntriesCount = buf.readUInt16LE(eocdOffset + 10)
  const cdSize = buf.readUInt32LE(eocdOffset + 12)
  let cursor = buf.readUInt32LE(eocdOffset + 16)
  const cdStart = cursor
  if (cdEntriesCount > ZIP_MAX_ENTRIES || cursor + cdSize !== eocdOffset ||
      buf.readUInt32LE(eocdOffset + 4) !== 0) throw badZip()

  let expandedBytes = 0
  const visitedHeaders = new Set<number>()
  for (let i = 0; i < cdEntriesCount; i++) {
    if (cursor + 46 > eocdOffset || buf.readUInt32LE(cursor) !== 0x02014b50) throw badZip()
    const method = buf.readUInt16LE(cursor + 10)
    const compressedSize = buf.readUInt32LE(cursor + 20)
    const expandedSize = buf.readUInt32LE(cursor + 24)
    const fileNameLen = buf.readUInt16LE(cursor + 28)
    const next = cursor + 46 + fileNameLen + buf.readUInt16LE(cursor + 30) + buf.readUInt16LE(cursor + 32)
    const local = buf.readUInt32LE(cursor + 42)
    if (next > eocdOffset) throw badZip()
    const name = buf.toString('utf-8', cursor + 46, cursor + 46 + fileNameLen)
    cursor = next

    if (entryFilter && !entryFilter(name)) continue
    if (visitedHeaders.has(local) || local + 30 > cdStart || buf.readUInt32LE(local) !== 0x04034b50) throw badZip()
    visitedHeaders.add(local)
    const dataStart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const entryLimit = !validateOnly || spreadsheetXml.test(name) ? ZIP_ENTRY_LIMIT : ZIP_TOTAL_LIMIT
    const remaining = ZIP_TOTAL_LIMIT - expandedBytes
    if (dataStart + compressedSize > cdStart || expandedSize > entryLimit || expandedSize > remaining) throw badZip()
    const compressed = buf.subarray(dataStart, dataStart + compressedSize)
    const maxOutputLength = expandedSize === 0 ? 1 : Math.max(1, Math.min(entryLimit, expandedSize, remaining))
    const data = method === 0 ? compressed
      : method === 8 ? zlib.inflateRawSync(compressed, { maxOutputLength })
      : null
    if (!data || data.length !== expandedSize) throw badZip()
    expandedBytes += data.length
    if (!validateOnly) result.set(name, data)
  }
  if (cursor !== eocdOffset) throw badZip()
  return result
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
}

function extractTextFromWordXml(xml: string): string {
  return xml.split(/<\/w:p>/i)
    .map((paragraph) => [...paragraph.matchAll(/<w:t(?:\s[^<>]*)?>([^<]*)<\/w:t>/gi)]
      .map((match) => decodeXmlEntities(match[1]))
      .join('').trim())
    .filter(Boolean)
    .join('\n')
}

function extractTextFromSlideXml(xml: string): string {
  return [...xml.matchAll(/<a:t(?:\s[^<>]*)?>([^<]*)<\/a:t>/gi)]
    .map((match) => decodeXmlEntities(match[1]).trim())
    .filter(Boolean)
    .join(' ')
}

function readWordText(buf: Buffer): string {
  const entries = readZipEntries(buf, (name) => wordTextEntry.test(name))
  const headers = [...entries.keys()].filter((name) => name !== 'word/document.xml').sort()
  return ['word/document.xml', ...headers]
    .map((name) => extractTextFromWordXml(entries.get(name)?.toString('utf-8') ?? ''))
    .filter(Boolean)
    .join('\n')
}

function readSlideLines(buf: Buffer): string[] {
  const entries = readZipEntries(buf, (name) => slideTextEntry.test(name))
  const byNumber = new Map<number, { text?: string; notes?: string }>()
  for (const [name, entry] of entries) {
    const number = Number(/(\d+)\.xml$/i.exec(name)?.[1])
    const parts = byNumber.get(number) ?? {}
    const key = /^ppt\/slides\//i.test(name) ? 'text' : 'notes'
    parts[key] = extractTextFromSlideXml(entry.toString('utf-8'))
    byNumber.set(number, parts)
  }
  return [...byNumber.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([number, { text, notes }]) => {
      return text || notes ? [`P${number}: ${text ?? ''}${notes ? `\n备注：${notes}` : ''}`] : []
    })
}

async function readSpreadsheetSections(buf: Buffer): Promise<string[]> {
  // ExcelJS expands the ZIP internally, so verify actual expansion before handing it the archive.
  readZipEntries(buf, undefined, true)
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buf as NonNullable<Parameters<typeof wb.xlsx.load>[0]>)
  const sections: string[] = []
  wb.eachSheet((sheet) => {
    const rows: string[] = []
    sheet.eachRow((row) => {
      if (rows.length >= 80) return
      const values = (row.values as unknown[]).slice(1)
        .map((value) => value && typeof value === 'object' && 'result' in value
          ? String(value.result ?? '')
          : String(value ?? ''))
        .filter((value) => value.trim().length > 0)
      if (values.length > 0) rows.push(values.join(' | '))
    })
    if (rows.length) sections.push(`[Sheet: ${sheet.name}]\n${rows.join('\n')}`)
  })
  return sections
}

function extractBasicPdfText(buf: Buffer): string {
  const raw = buf.toString('latin1')
  const startMarker = /(?:^|[^a-z])stream\r?\n/g
  const endMarker = /\r?\nendstream\b/g
  const textOps = /\(([^()\\]{2,200})\)\s*Tj/g
  const chunks: string[] = []
  let textLength = 0
  let expandedBytes = 0
  const scanTextOps = (content: string): void => {
    textOps.lastIndex = 0
    let match: RegExpExecArray | null
    while (textLength < 12000 && (match = textOps.exec(content))) {
      const text = match[1].trim()
      if (/[\w\u4e00-\u9fa5]{2,}/.test(text)) {
        chunks.push(text)
        textLength += text.length + 1
      }
    }
  }

  for (let scanned = 0; scanned < PDF_MAX_STREAMS && textLength < 12000 &&
      expandedBytes < ZIP_TOTAL_LIMIT && startMarker.exec(raw); scanned++) {
    const start = startMarker.lastIndex
    endMarker.lastIndex = start
    const end = endMarker.exec(raw)
    if (!end) break
    startMarker.lastIndex = endMarker.lastIndex
    if (end.index - start > PDF_STREAM_LIMIT) continue
    const data = buf.subarray(start, end.index)
    const maxOutputLength = Math.max(1, Math.min(PDF_STREAM_LIMIT, ZIP_TOTAL_LIMIT - expandedBytes))
    try {
      const inflated = zlib.inflateSync(data, { maxOutputLength })
      expandedBytes += inflated.length
      scanTextOps(inflated.toString('utf-8'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') {
        expandedBytes += maxOutputLength
        continue
      }
      const available = Math.min(data.length, ZIP_TOTAL_LIMIT - expandedBytes)
      expandedBytes += available
      scanTextOps(data.toString('latin1', 0, available))
    }
  }
  return chunks.join('\n').slice(0, 12000).trim()
}

export const LIBRARY_DOCUMENT_MIME_TYPES: ReadonlyMap<string, string> = new Map([
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.pdf', 'application/pdf'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.txt', 'text/plain'],
  ['.md', 'text/markdown']
])

const libraryDocumentLimits: Readonly<Record<string, number>> = {
  '.pptx': 25, '.docx': 25, '.pdf': 25, '.xlsx': 15, '.txt': 5, '.md': 5
}

async function readDocumentPrefix(filePath: string, limit: number, truncate = false): Promise<{
  buffer: Buffer; oversized: boolean
}> {
  const file = await fs.promises.open(filePath, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    if (!stat.isFile()) throw new Error('只支持解析普通文件')
    if (stat.size > limit && !truncate) return { buffer: Buffer.alloc(0), oversized: true }
    const buffer = Buffer.allocUnsafe(Math.min(stat.size + 1, limit + 1))
    let length = 0
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, null)
      if (!bytesRead) break
      length += bytesRead
    }
    if (length > stat.size && stat.size < limit) throw new Error('读取时文件大小发生变化')
    return { buffer: buffer.subarray(0, Math.min(length, limit)), oversized: length > limit }
  } finally {
    await file.close()
  }
}

export async function parseLibraryDocument(filePath: string, originalFileName: string, sizeBytes: number): Promise<{
  parseStatus: LibraryAttachment['parseStatus']
  parseNote: string
  excerpt: string
}> {
  const ext = path.extname(originalFileName).toLowerCase()
  if (!LIBRARY_DOCUMENT_MIME_TYPES.has(ext)) {
    return { parseStatus: 'failed', parseNote: '不支持自动提取此文档格式。', excerpt: '' }
  }
  if (sizeBytes > libraryDocumentLimits[ext] * 1024 * 1024) {
    return { parseStatus: 'skipped_large', parseNote: '文件较大，已归档原件但跳过自动全文提取', excerpt: '' }
  }
  try {
    const { buffer, oversized } = await readDocumentPrefix(filePath, libraryDocumentLimits[ext] * 1024 * 1024)
    if (oversized) return { parseStatus: 'skipped_large', parseNote: '文件较大，已归档原件但跳过自动全文提取', excerpt: '' }
    let text: string
    switch (ext) {
      case '.pptx': text = readSlideLines(buffer).join('\n'); break
      case '.docx': text = readWordText(buffer); break
      case '.pdf': text = extractBasicPdfText(buffer); break
      case '.xlsx': text = (await readSpreadsheetSections(buffer)).join('\n\n'); break
      default: text = buffer.toString('utf-8').trim()
    }
    if (!text) {
      const parseNote = ext === '.pdf'
        ? '未提取到 PDF 文本。扫描件或特殊字体需要 OCR 或打开原件查看。'
        : '已归档原件，未提取到可读文本。'
      return { parseStatus: 'partial', parseNote, excerpt: '' }
    }
    return {
      parseStatus: 'parsed',
      parseNote: text.length > 6000 ? '已自动提取文本并保留前 6,000 字。' : '已自动提取文本。',
      excerpt: text.slice(0, 6000)
    }
  } catch {
    return { parseStatus: 'failed', parseNote: '自动提取失败，原件已归档。', excerpt: '' }
  }
}

export interface ParsedBriefFile {
  extractedText: string
  parseNote: string
}

export async function parseBriefDocument(filePath: string): Promise<ParsedBriefFile> {
  const ext = path.extname(filePath).toLowerCase()
  const fileName = path.basename(filePath)
  const plainText = ['.txt', '.md', '.markdown', '.csv', '.json'].includes(ext)
  const limitMb = plainText ? 5 : libraryDocumentLimits[ext]
  const { buffer, oversized } = limitMb
    ? await readDocumentPrefix(filePath, limitMb * 1024 * 1024, plainText)
    : { buffer: Buffer.alloc(0), oversized: false }

  if (plainText) {
    const text = (oversized ? new TextDecoder().decode(buffer, { stream: true }) : buffer.toString('utf-8')).trim()
    return {
      extractedText: text,
      parseNote: oversized ? `文件超过 ${limitMb} MB，仅提取开头的文本。原件已归档。`
        : `已完整读取文本文件 ${fileName}（${text.length} 字）`
    }
  }
  if (oversized) return {
    extractedText: `[已归档附件：${fileName}（位于 brief/${fileName}）]`,
    parseNote: `文件超过 ${limitMb} MB，已归档原件并跳过自动全文提取。`
  }

  if (ext === '.docx') {
    let text = ''
    try {
      text = readWordText(buffer)
    } catch {
      // Keep the archived source available to the local agent.
    }
    if (text) {
      return {
        extractedText: `【来源 Word 文档：${fileName}】\n${text}`,
        parseNote: `已自动解析 Word 文档 ${fileName}（提取 ${text.length} 字）`
      }
    }
    return {
      extractedText: `[已归档 Word 文档：${fileName}（位于 brief/${fileName}）]`,
      parseNote: `已归档 ${fileName}`
    }
  }

  if (ext === '.pptx') {
    let slideLines: string[] = []
    try {
      slideLines = readSlideLines(buffer)
    } catch {
      // Keep the archived source available to the local agent.
    }
    if (slideLines.length > 0) {
      return {
        extractedText: `【来源 PPT 文档：${fileName}，共 ${slideLines.length} 页文本】\n${slideLines.join('\n')}`,
        parseNote: `已自动解析 PPT ${fileName}（提取 ${slideLines.length} 页文字）`
      }
    }
    return {
      extractedText: `[已归档 PPT 文档：${fileName}（位于 brief/${fileName}）]`,
      parseNote: `已归档 ${fileName}`
    }
  }

  if (ext === '.xlsx') {
    try {
      const sections = await readSpreadsheetSections(buffer)
      if (sections.length > 0) {
        return {
          extractedText: `【来源 Excel 文档：${fileName}】\n${sections.join('\n\n')}`,
          parseNote: `已解析 Excel ${fileName}（共 ${sections.length} 个工作表）`
        }
      }
    } catch {
      // Keep the archived source available to the local agent.
    }
  }

  if (ext === '.pdf') {
    const extracted = extractBasicPdfText(buffer)
    if (extracted.length > 40) {
      return {
        extractedText: `【来源 PDF 文档：${fileName}】\n${extracted}\n\n[原始 PDF 已归档至项目目录 brief/${fileName}，本地 Agent 可直接完整阅读]`,
        parseNote: `已提取 PDF 文本并归档原件（${fileName}）`
      }
    }
    return {
      extractedText: `[已归档扫描/矢量 PDF 附件：${fileName}（位于 brief/${fileName}）。本地 Antigravity / Codex Agent 执行时可直接读取该 PDF 原件]`,
      parseNote: `已归档 PDF 原件 ${fileName}`
    }
  }

  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    return {
      extractedText: `[已归档 Brief 截图/参考图：${fileName}（位于 brief/${fileName}）]`,
      parseNote: `已归档图片附件 ${fileName}`
    }
  }

  return {
    extractedText: `[已归档附件：${fileName}（位于 brief/${fileName}）]`,
    parseNote: `已归档文件 ${fileName}`
  }
}
