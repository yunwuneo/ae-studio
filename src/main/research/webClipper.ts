import type { WebClipResult } from '../../shared/types'
import htmlEntities from './htmlEntities.json'
import {
  downloadSafeRasterImage,
  fetchWebPreview,
  parsePublicHttpUrl,
  SafeFetchError,
  sniffRasterImage
} from './safeFetch'

const friendlyNames: Array<[string, string]> = [
  ['xiaohongshu.com', '小红书'], ['xhslink.com', '小红书'], ['rednote.com', '小红书'],
  ['mp.weixin.qq.com', '微信公众号'], ['behance.net', 'Behance'],
  ['archdaily.com', 'ArchDaily'], ['archdaily.cn', 'ArchDaily'],
  ['digitaling.com', '数英'], ['pinterest.com', 'Pinterest'], ['pin.it', 'Pinterest'],
  ['zcool.com.cn', '站酷'], ['dribbble.com', 'Dribbble'], ['huaban.com', '花瓣']
]
// WHATWG HTML named references from the standard-library html.entities.html5 table.
const entities: Readonly<Record<string, string>> = htmlEntities

function decodeEntities(value: string): string {
  return value.replace(/&(#(?:[xX][0-9a-fA-F]{1,8}|[0-9]{1,10})|[a-zA-Z][a-zA-Z0-9]{0,31});/g, (match, entity: string) => {
    if (!entity.startsWith('#')) return Object.hasOwn(entities, entity) ? entities[entity] : match
    const hex = entity[1]?.toLowerCase() === 'x'
    const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10)
    return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
      ? String.fromCodePoint(code)
      : '\ufffd'
  })
}

interface HtmlTag {
  name: string
  attributes: Map<string, string>
  end: number
}

function* scanTags(html: string): Generator<HtmlTag> {
  for (let start = html.indexOf('<'); start >= 0; start = html.indexOf('<', start + 1)) {
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4)
      if (end < 0) return
      start = end + 2
      continue
    }

    const opening = /[a-z][a-z0-9:-]*/iy
    opening.lastIndex = start + 1
    const match = opening.exec(html)
    if (!match) continue

    let end = opening.lastIndex
    let quote = ''
    for (; end < html.length; end++) {
      const character = html[end]
      if (quote) {
        if (character === quote) quote = ''
      } else if (character === '"' || character === "'") {
        quote = character
      } else if (character === '>' || character === '<') {
        break
      }
    }
    if (html[end] !== '>') {
      start = end - 1
      continue
    }
    start = end

    const name = match[0].toLowerCase()
    if (name === 'script' || name === 'style') {
      const closing = name === 'script' ? /<\/script\s*>/gi : /<\/style\s*>/gi
      closing.lastIndex = end + 1
      if (!closing.exec(html)) return
      start = closing.lastIndex - 1
      continue
    }

    if (name !== 'meta' && name !== 'link' && name !== 'title') continue
    const attributes = new Map<string, string>()
    const attributePattern = /([^\s/"'=<>`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
    const rawAttributes = html.slice(opening.lastIndex, end)
    for (const attribute of rawAttributes.matchAll(attributePattern)) {
      const key = attribute[1].toLowerCase()
      if (!attributes.has(key)) attributes.set(key, attribute[2] ?? attribute[3] ?? attribute[4] ?? '')
    }
    yield { name, attributes, end: end + 1 }
  }
}

function findCharset(content: string): string | undefined {
  return /\bcharset\s*=\s*["']?([a-z\d._-]+)/i.exec(content)?.[1]
}

function decodeHtml(body: Buffer, header: string): string {
  const charsets = [findCharset(header)]
  const probe = body.toString('latin1', 0, Math.min(body.length, 16 * 1024))
  for (const { name, attributes } of scanTags(probe)) {
    if (name !== 'meta') continue
    charsets.push(attributes.get('charset'))
    if (attributes.get('http-equiv')?.toLowerCase() === 'content-type') {
      charsets.push(findCharset(attributes.get('content') ?? ''))
    }
  }
  for (const charset of charsets) {
    if (!charset) continue
    try {
      return new TextDecoder(charset.trim()).decode(body)
    } catch {
      // Try the next charset declaration.
    }
  }
  return body.toString('utf-8')
}

function tidy(text: string, maxLength: number): string {
  return decodeEntities(text).replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

function usableImageUrl(value: string, finalUrl: string): string {
  if (!value) return ''
  try {
    return parsePublicHttpUrl(new URL(decodeEntities(value).trim(), finalUrl).href).href
  } catch {
    return ''
  }
}

function readMetadata(html: string, finalUrl: string) {
  const metadata = new Map<string, string>()
  let documentTitle = ''
  let linkedImage = ''
  for (const { name, attributes, end } of scanTags(html)) {
    if (name === 'title' && !documentTitle) {
      const nextTag = html.indexOf('<', end)
      if (nextTag >= 0) documentTitle = tidy(html.slice(end, nextTag), 200)
    } else if (name === 'link' && !linkedImage && attributes.get('rel')?.toLowerCase().split(/\s+/).includes('image_src')) {
      linkedImage = attributes.get('href') ?? ''
    } else if (name === 'meta') {
      const key = (attributes.get('property') || attributes.get('name'))?.toLowerCase()
      const value = attributes.get('content')
      if (key && value?.trim() && !metadata.has(key)) metadata.set(key, value)
    }
  }

  const first = (keys: string[], max: number): string =>
    keys.map((key) => tidy(metadata.get(key) ?? '', max)).find(Boolean) ?? ''

  return {
    title: first(['og:title', 'twitter:title'], 200) || documentTitle,
    documentTitle,
    description: first(['og:description', 'description'], 2000),
    sourceName: first(['og:site_name'], 80),
    remoteImageUrl: [metadata.get('og:image:secure_url'), metadata.get('og:image'), metadata.get('twitter:image'), linkedImage]
      .map((image) => usableImageUrl(image ?? '', finalUrl))
      .find(Boolean) ?? ''
  }
}

function siteName(value: string): string {
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/\.$/, '')
    return friendlyNames.find(([domain]) => host === domain || host.endsWith(`.${domain}`))?.[1] ||
      (/(^|\.)pinterest\.[a-z.]+$/.test(host) ? 'Pinterest' : host)
  } catch {
    return ''
  }
}

function fallbackResult(url: string, finalUrl?: string): WebClipResult {
  const sourceName = (siteName(finalUrl || url) || siteName(url)).slice(0, 80)
  return {
    url, finalUrl, sourceName,
    status: 'ok', detectedKind: 'web_link', description: '', remoteImageUrl: '',
    title: sourceName ? `${sourceName} · 网页灵感` : '网页灵感',
    coverCached: false, reasonCode: 'OK', note: ''
  }
}

export async function previewWebUrl(url: string): Promise<WebClipResult> {
  return (await captureWebUrl(url)).preview
}

export async function captureWebUrl(url: string): Promise<{ preview: WebClipResult; cover?: Buffer }> {
  url = url.trim()
  try {
    const response = await fetchWebPreview(url)
    const fallback = { ...fallbackResult(url, response.finalUrl), httpStatus: response.httpStatus }
    if (response.contentType.startsWith('image/')) {
      if (!sniffRasterImage(response.body)) {
        throw new SafeFetchError('UNSUPPORTED_CONTENT_TYPE', '响应不是受支持的光栅图片。', response.httpStatus, response.finalUrl)
      }
      return {
        preview: {
          ...fallback,
          detectedKind: 'image',
          title: `${fallback.sourceName} · 图片灵感`,
          remoteImageUrl: response.finalUrl
        },
        cover: response.body
      }
    }

    const data = readMetadata(decodeHtml(response.body, response.contentTypeHeader), response.finalUrl)
    const blockedTitle = /just a moment|attention required|验证码|安全验证|环境异常|访问受限|登录|sign[ -]?in|log[ -]?in|captcha/i
    if (blockedTitle.test(data.title) || blockedTitle.test(data.documentTitle)) {
      return {
        preview: {
          ...fallback, status: 'degraded', reasonCode: 'LOGIN_OR_CAPTCHA',
          note: '网站要求登录或安全验证，可手动填写标题、描述和封面。'
        }
      }
    }
    return {
      preview: {
        ...fallback,
        title: data.title || fallback.title,
        description: data.description,
        sourceName: data.sourceName || fallback.sourceName,
        remoteImageUrl: data.remoteImageUrl
      }
    }
  } catch (error) {
    const failure = error instanceof SafeFetchError
      ? error
      : new SafeFetchError('NETWORK_ERROR', '无法读取网页，可手动填写资产信息。')
    const degraded = failure.reasonCode === 'TIMEOUT' ||
      (failure.reasonCode === 'HTTP_BLOCKED' && [401, 403, 429, 503].includes(failure.httpStatus ?? 0))
    return {
      preview: {
        ...fallbackResult(url, failure.finalUrl),
        status: degraded ? 'degraded' : 'failed',
        reasonCode: failure.reasonCode,
        httpStatus: failure.httpStatus,
        note: degraded ? `${failure.message} 可手动填写资产信息。` : failure.message
      }
    }
  }
}

export async function downloadSafeCoverImage(imageUrl: string, refererOrigin?: string) {
  const deadline = AbortSignal.timeout(10_000)
  const referer = refererOrigin ? `${parsePublicHttpUrl(refererOrigin).origin}/` : undefined
  try {
    return await downloadSafeRasterImage(imageUrl, referer, deadline)
  } catch (error) {
    if (referer && error instanceof SafeFetchError && error.httpStatus === 403) {
      return downloadSafeRasterImage(imageUrl, undefined, deadline)
    }
    throw error
  }
}
