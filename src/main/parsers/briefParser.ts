import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import ExcelJS from 'exceljs'

interface ZipEntry {
  fileName: string
  compressionMethod: number
  compressedSize: number
  localHeaderOffset: number
}

function readZipEntries(buf: Buffer): Map<string, Buffer> {
  const result = new Map<string, Buffer>()

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) return result

  const cdEntriesCount = buf.readUInt16LE(eocdOffset + 10)
  const cdOffset = buf.readUInt32LE(eocdOffset + 16)
  const entries: ZipEntry[] = []

  let cursor = cdOffset
  for (let i = 0; i < cdEntriesCount && cursor + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) break
    const compressionMethod = buf.readUInt16LE(cursor + 10)
    const compressedSize = buf.readUInt32LE(cursor + 20)
    const fileNameLen = buf.readUInt16LE(cursor + 28)
    const extraLen = buf.readUInt16LE(cursor + 30)
    const commentLen = buf.readUInt16LE(cursor + 32)
    const localHeaderOffset = buf.readUInt32LE(cursor + 42)
    const fileName = buf.subarray(cursor + 46, cursor + 46 + fileNameLen).toString('utf-8')
    entries.push({ fileName, compressionMethod, compressedSize, localHeaderOffset })
    cursor += 46 + fileNameLen + extraLen + commentLen
  }

  for (const entry of entries) {
    const lh = entry.localHeaderOffset
    if (lh + 30 > buf.length || buf.readUInt32LE(lh) !== 0x04034b50) continue
    const fnLen = buf.readUInt16LE(lh + 26)
    const exLen = buf.readUInt16LE(lh + 28)
    const dataStart = lh + 30 + fnLen + exLen
    const slice = buf.subarray(dataStart, dataStart + entry.compressedSize)

    try {
      if (entry.compressionMethod === 0) {
        result.set(entry.fileName, slice)
      } else if (entry.compressionMethod === 8) {
        result.set(entry.fileName, zlib.inflateRawSync(slice))
      }
    } catch {
      // skip unreadable entry
    }
  }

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
  const paragraphs = xml.split(/<\/w:p>/i)
  const lines: string[] = []
  for (const p of paragraphs) {
    const matches = p.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi)
    if (!matches || matches.length === 0) continue
    const line = matches
      .map((m) => decodeXmlEntities(m.replace(/<[^>]+>/g, '')))
      .join('')
      .trim()
    if (line) lines.push(line)
  }
  return lines.join('\n')
}

function extractTextFromSlideXml(xml: string): string {
  const matches = xml.match(/<a:t[^>]*>([\s\S]*?)<\/a:t>/gi)
  if (!matches || matches.length === 0) return ''
  return matches
    .map((m) => decodeXmlEntities(m.replace(/<[^>]+>/g, '')).trim())
    .filter(Boolean)
    .join(' ')
}

function extractBasicPdfText(buf: Buffer): string {
  // Extract readable text inside PDF parenthesized strings / Tj / TJ operators where uncompressed
  const raw = buf.toString('latin1')
  const chunks: string[] = []
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  let match: RegExpExecArray | null

  const scanTextOps = (content: string): void => {
    const textMatches = content.match(/\(([^()\\]{2,200})\)\s*Tj/g) || []
    for (const tm of textMatches) {
      const inner = tm.slice(1, tm.lastIndexOf(')')).trim()
      if (/[\w\u4e00-\u9fa5]{2,}/.test(inner)) {
        chunks.push(inner)
      }
    }
  }

  while ((match = streamRegex.exec(raw)) !== null) {
    const streamBytes = Buffer.from(match[1], 'latin1')
    try {
      const inflated = zlib.inflateSync(streamBytes).toString('utf-8')
      scanTextOps(inflated)
    } catch {
      scanTextOps(match[1])
    }
  }

  return chunks.join('\n').slice(0, 12000).trim()
}

export interface ParsedBriefFile {
  extractedText: string
  parseNote: string
}

export async function parseBriefDocument(filePath: string): Promise<ParsedBriefFile> {
  const ext = path.extname(filePath).toLowerCase()
  const fileName = path.basename(filePath)

  if (['.txt', '.md', '.markdown', '.csv', '.json'].includes(ext)) {
    const text = fs.readFileSync(filePath, 'utf-8').trim()
    return {
      extractedText: text,
      parseNote: `已完整读取文本文件 ${fileName}（${text.length} 字）`
    }
  }

  if (ext === '.docx') {
    const buf = fs.readFileSync(filePath)
    const entries = readZipEntries(buf)
    const docXml = entries.get('word/document.xml')?.toString('utf-8')
    if (docXml) {
      const text = extractTextFromWordXml(docXml)
      if (text) {
        return {
          extractedText: `【来源 Word 文档：${fileName}】\n${text}`,
          parseNote: `已自动解析 Word 文档 ${fileName}（提取 ${text.length} 字）`
        }
      }
    }
    return {
      extractedText: `[已归档 Word 文档：${fileName}（位于 brief/${fileName}）]`,
      parseNote: `已归档 ${fileName}`
    }
  }

  if (ext === '.pptx') {
    const buf = fs.readFileSync(filePath)
    const entries = readZipEntries(buf)
    const slideNames = [...entries.keys()]
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/\d+/)?.[0] || 0)
        const nb = Number(b.match(/\d+/)?.[0] || 0)
        return na - nb
      })

    const slideLines: string[] = []
    for (const [idx, sName] of slideNames.entries()) {
      const xml = entries.get(sName)?.toString('utf-8') || ''
      const text = extractTextFromSlideXml(xml)
      if (text) {
        slideLines.push(`P${idx + 1}: ${text}`)
      }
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
      const wb = new ExcelJS.Workbook()
      await wb.xlsx.readFile(filePath)
      const sections: string[] = []
      wb.eachSheet((ws) => {
        const rows: string[] = []
        ws.eachRow((row) => {
          const vals = (row.values as unknown[])
            .slice(1)
            .map((v) => (v && typeof v === 'object' && 'result' in v ? String((v as { result: unknown }).result) : String(v ?? '')))
            .filter((s) => s.trim().length > 0)
          if (vals.length > 0) rows.push(vals.join(' | '))
        })
        if (rows.length > 0) {
          sections.push(`[Sheet: ${ws.name}]\n${rows.slice(0, 80).join('\n')}`)
        }
      })
      if (sections.length > 0) {
        return {
          extractedText: `【来源 Excel 文档：${fileName}】\n${sections.join('\n\n')}`,
          parseNote: `已解析 Excel ${fileName}（共 ${sections.length} 个工作表）`
        }
      }
    } catch {
      // fall through
    }
  }

  if (ext === '.pdf') {
    const buf = fs.readFileSync(filePath)
    const extracted = extractBasicPdfText(buf)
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
