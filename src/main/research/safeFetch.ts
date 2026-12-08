import { promises as dns } from 'node:dns'
import http, { type IncomingMessage } from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import { MAX_UPLOAD_IMAGE_BYTES, type WebClipReasonCode } from '../../shared/types'
import { isPublicHttpHost, parseHttpUrl } from '../../shared/publicHttpUrl'

const MAX_HTML_BYTES = 2 * 1024 * 1024
const MIN_IMAGE_BYTES = 512
export const MAX_RASTER_BYTES = MAX_UPLOAD_IMAGE_BYTES
export const RASTER_MIME_TYPES: ReadonlyMap<string, string> = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp']
])

export class SafeFetchError extends Error {
  constructor(
    public readonly reasonCode: WebClipReasonCode,
    message: string,
    public readonly httpStatus?: number,
    public readonly finalUrl?: string
  ) {
    super(message)
  }
}

export function sniffRasterImage(buf: Buffer): { ext: 'png' | 'jpg' | 'webp' | 'gif'; mimeType: string } | null {
  if (buf.length >= 33 && buf.subarray(0, 8).equals(PNG_SIGNATURE) &&
      buf.readUInt32BE(8) === 13 && buf.toString('latin1', 12, 16) === 'IHDR' &&
      buf.readUInt32BE(16) > 0 && buf.readUInt32BE(20) > 0) {
    return { ext: 'png', mimeType: 'image/png' }
  }
  if (buf.length >= 64 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mimeType: 'image/jpeg' }
  }
  const gifHeader = buf.toString('latin1', 0, 6)
  if (buf.length >= 26 && (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') &&
      buf.readUInt16LE(6) > 0 && buf.readUInt16LE(8) > 0) {
    return { ext: 'gif', mimeType: 'image/gif' }
  }
  if (buf.length >= 30 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    const end = buf.readUInt32LE(4) + 8
    const header = buf.toString('latin1', 12, 16)
    if (end <= buf.length && end >= 30 && ['VP8 ', 'VP8L', 'VP8X'].includes(header)) {
      let cursor = 12
      while (cursor + 8 <= end) {
        const length = buf.readUInt32LE(cursor + 4)
        cursor += 8 + length + (length % 2)
      }
      if (cursor === end) return { ext: 'webp', mimeType: 'image/webp' }
    }
  }
  return null
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
export function parsePublicHttpUrl(value: string): URL {
  const url = parseHttpUrl(value)
  if (!url) throw new SafeFetchError('INVALID_URL', '请提供有效的 HTTP 或 HTTPS 链接。')
  if (!isPublicHttpHost(url.hostname)) {
    throw new SafeFetchError('SSRF_BLOCKED', '无法访问本地或私有网络地址。')
  }
  return url
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 4) return isPublicHttpHost(address)
  return family === 6 && !address.includes('%') && isPublicHttpHost(new URL(`http://[${address}]/`).hostname)
}

function withAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
    void promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

async function resolvePublicAddress(url: URL, signal: AbortSignal): Promise<{ address: string; family: number }> {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const family = isIP(host)
  signal.throwIfAborted()
  const addresses = family
    ? [{ address: host, family }]
    : await withAbort(dns.lookup(host, { all: true, verbatim: true }), signal)

  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new SafeFetchError('SSRF_BLOCKED', '目标地址包含本地、保留或私有网络 IP。', undefined, url.href)
  }
  return addresses.find((address) => address.family === 4) ?? addresses[0]
}

function makeRequest(
  url: URL,
  pinned: { address: string; family: number },
  signal: AbortSignal,
  mode: 'preview' | 'image',
  referer?: string
): Promise<IncomingMessage> {
  const request = url.protocol === 'https:' ? https.request : http.request
  return new Promise((resolve, reject) => {
    const req = request(url, {
      agent: false,
      family: pinned.family,
      lookup: (_host, _options, callback) => callback(null, pinned.address, pinned.family),
      method: 'GET',
      signal,
      headers: {
        Accept: mode === 'image' ? 'image/png,image/jpeg,image/webp,image/gif' : 'text/html,application/xhtml+xml,image/*',
        'Accept-Encoding': 'identity',
        'User-Agent': 'AE-Studio/0.1',
        ...(referer ? { Referer: referer } : {})
      }
    }, resolve)
    req.on('error', reject)
    req.end()
  })
}

function contentTypeOf(response: IncomingMessage): string {
  return (response.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase()
}

async function readBody(response: IncomingMessage, image: boolean): Promise<Buffer> {
  const limit = image ? MAX_RASTER_BYTES : MAX_HTML_BYTES
  const contentLength = Number(response.headers['content-length'])
  if (image && (contentLength < MIN_IMAGE_BYTES || contentLength > limit)) {
    throw new SafeFetchError('UNSUPPORTED_CONTENT_TYPE', '图片大小须在 512 B 至 10 MB 之间。')
  }

  const chunks: Buffer[] = []
  let length = 0
  let tail = ''
  let seenHead = false
  for await (const chunk of response as AsyncIterable<Buffer>) {
    if (image && length + chunk.length > limit) {
      throw new SafeFetchError('UNSUPPORTED_CONTENT_TYPE', '图片大于 10 MB。')
    }
    let part = chunk.subarray(0, limit - length)
    let headClosed = false
    if (!image) {
      const sample = tail + part.toString('latin1').toLowerCase()
      const end = sample.indexOf('</head>')
      headClosed = end >= 0
      if (headClosed) part = part.subarray(0, end + 7 - tail.length)
      seenHead ||= /<head[\s>]/.test(sample)
      tail = sample.slice(-6)
    }
    chunks.push(part)
    length += part.length
    if (!image && (headClosed || length === limit || (seenHead && length >= 512 * 1024))) break
  }
  if (image && length < MIN_IMAGE_BYTES) {
    throw new SafeFetchError('UNSUPPORTED_CONTENT_TYPE', '图片小于 512 B。')
  }
  return Buffer.concat(chunks, length)
}

interface SafeResponse {
  finalUrl: string
  httpStatus: number
  contentType: string
  contentTypeHeader: string
  body: Buffer
}

const redirectStatuses = new Set([301, 302, 303, 307, 308])
const rasterTypes = new Set([...RASTER_MIME_TYPES.values(), 'image/jpg'])
const htmlTypes = new Set(['text/html', 'application/xhtml+xml'])

async function safeFetch(
  value: string,
  mode: 'preview' | 'image',
  referer?: string,
  deadline?: AbortSignal
): Promise<SafeResponse> {
  const startedAt = performance.now()
  const total = AbortSignal.timeout(mode === 'image' ? 10_000 : 12_000)
  const visited = new Set<string>()
  let url = parsePublicHttpUrl(value)
  if (url.protocol === 'http:' && referer?.startsWith('https:')) referer = undefined

  for (let hop = 0; ; hop++) {
    url.hash = ''
    if (visited.has(url.href)) {
      throw new SafeFetchError('TOO_MANY_REDIRECTS', '链接重定向成环。', undefined, url.href)
    }
    visited.add(url.href)
    const signal = AbortSignal.any([total, deadline ?? total, AbortSignal.timeout(8_000)])
    let response: IncomingMessage | undefined
    let httpStatus: number | undefined
    let imageTimer: ReturnType<typeof setTimeout> | undefined
    try {
      const pinned = await resolvePublicAddress(url, signal)
      response = await makeRequest(url, pinned, signal, mode, referer)
      httpStatus = response.statusCode ?? 0
      if (redirectStatuses.has(httpStatus) && response.headers.location) {
        if (hop >= 5) throw new SafeFetchError('TOO_MANY_REDIRECTS', '链接重定向超过 5 次。')
        let redirect: URL
        try {
          redirect = new URL(response.headers.location, url)
        } catch {
          throw new SafeFetchError('INVALID_URL', '链接返回了无效的重定向地址。')
        }
        const nextUrl = parsePublicHttpUrl(redirect.href)
        if (url.protocol === 'https:' && nextUrl.protocol === 'http:') referer = undefined
        url = nextUrl
        continue
      }
      if (httpStatus < 200 || httpStatus >= 300) {
        throw new SafeFetchError('HTTP_BLOCKED', `网站返回 HTTP ${httpStatus}，无法自动读取内容。`)
      }

      const contentType = contentTypeOf(response)
      const image = mode === 'image' || rasterTypes.has(contentType)
      if (image && contentType && !rasterTypes.has(contentType) && contentType !== 'application/octet-stream') {
        throw new SafeFetchError('UNSUPPORTED_CONTENT_TYPE', '链接未返回受支持的光栅图片。')
      }
      if (!image && contentType && !htmlTypes.has(contentType)) {
        throw new SafeFetchError('UNSUPPORTED_CONTENT_TYPE', '链接未返回可读取的网页或光栅图片。')
      }
      if (image && mode === 'preview') {
        // A URL preview may discover a direct image after following redirects.
        const remaining = 10_000 - (performance.now() - startedAt)
        if (remaining <= 0) throw new SafeFetchError('TIMEOUT', '网站响应超时，未能读取内容。')
        imageTimer = setTimeout(() => response?.destroy(
          new SafeFetchError('TIMEOUT', '网站响应超时，未能读取内容。')
        ), remaining)
      }
      return {
        finalUrl: url.href,
        httpStatus,
        contentType,
        contentTypeHeader: response.headers['content-type'] || '',
        body: await readBody(response, image)
      }
    } catch (error) {
      if (error instanceof SafeFetchError) {
        throw new SafeFetchError(error.reasonCode, error.message, error.httpStatus ?? httpStatus, error.finalUrl ?? url.href)
      }
      if (signal.aborted) {
        throw new SafeFetchError('TIMEOUT', '网站响应超时，未能读取内容。', httpStatus, url.href)
      }
      throw new SafeFetchError('NETWORK_ERROR', '无法连接网站，请检查链接或稍后再试。', httpStatus, url.href)
    } finally {
      clearTimeout(imageTimer)
      response?.destroy()
    }
  }
}

export function fetchWebPreview(url: string): Promise<SafeResponse> {
  return safeFetch(url, 'preview')
}

export async function downloadSafeRasterImage(url: string, referer?: string, deadline?: AbortSignal) {
  const response = await safeFetch(url, 'image', referer, deadline)
  const image = sniffRasterImage(response.body)
  if (!image) {
    throw new SafeFetchError('UNSUPPORTED_CONTENT_TYPE', '响应不是受支持的光栅图片。', response.httpStatus, response.finalUrl)
  }
  return { ...image, buffer: response.body }
}
