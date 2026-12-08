import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import type { ReferenceCategory, ReferenceItem, WebReferenceCandidate } from '../../shared/types'

const KEYWORD_MAP: Array<[RegExp, string]> = [
  [/松木|木格栅|原木|木作|实木|胡桃木/, 'wooden pavilion interior'],
  [/宣纸|东方|中式|禅意|苔藓|枯山水/, 'japanese wood architecture'],
  [/香氛|香水|试香|美妆|护肤/, 'boutique retail interior'],
  [/快闪|pop-?up|中庭/, 'retail exhibition pavilion'],
  [/路演|巡展|户外|露营|单车|出行/, 'outdoor pavilion exhibition'],
  [/展会|展位|特装|门头|booth/, 'exhibition booth design'],
  [/灯光|氛围|色温|洗墙|灯箱/, 'interior gallery lighting'],
  [/互动|打卡|拍照|装置|艺术/, 'art installation gallery'],
  [/微水泥|混凝土|工业|极简/, 'minimalist concrete interior']
]

export function buildVisualSearchQuery(rawQuery: string): string {
  const trimmed = rawQuery.trim()
  if (!trimmed) return 'wooden pavilion interior'

  const asciiRatio = (trimmed.match(/[a-zA-Z0-9\s-]/g)?.length || 0) / Math.max(1, trimmed.length)
  if (asciiRatio > 0.7) {
    return trimmed.split(/\s+/).slice(0, 3).join(' ')
  }

  for (const [pattern, english] of KEYWORD_MAP) {
    if (pattern.test(trimmed)) {
      return english
    }
  }
  return 'exhibition interior design'
}

function getCategoryFallbackQuery(category: ReferenceCategory): string {
  switch (category) {
    case 'spatial':
      return 'wooden pavilion interior'
    case 'facade':
      return 'modern storefront architecture'
    case 'interaction':
      return 'art installation gallery'
    case 'lighting':
      return 'interior gallery lighting'
    case 'graphic':
      return 'exhibition signage design'
  }
}

export class ResearchService {
  public async searchWebReferences(rawQuery: string): Promise<WebReferenceCandidate[]> {
    const query = buildVisualSearchQuery(rawQuery)
    const fallbackShort = query.split(/\s+/).slice(0, 2).join(' ')

    for (const q of [...new Set([query, fallbackShort, 'exhibition architecture'])]) {
      const openverse = await this.searchOpenverse(q)
      if (openverse.length > 0) return openverse

      const wikimedia = await this.searchWikimedia(q)
      if (wikimedia.length > 0) return wikimedia
    }

    return []
  }

  private async searchOpenverse(query: string): Promise<WebReferenceCandidate[]> {
    try {
      const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
        query
      )}&page_size=12&mature=false`
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'AE-Studio/0.1 (Offline Event Workspace)' },
        signal: AbortSignal.timeout(10000)
      })
      if (!resp.ok) return []

      const data = (await resp.json()) as {
        results?: Array<{
          id?: string
          title?: string
          url?: string
          thumbnail?: string
          source?: string
          foreign_landing_url?: string
          tags?: Array<{ name?: string }>
          width?: number
          height?: number
        }>
      }

      return (data.results || [])
        .filter((r) => Boolean(r.url) && (r.width || 800) >= 400)
        .slice(0, 9)
        .map((r, idx) => ({
          id: r.id || `ov-${Date.now()}-${idx}`,
          title: (r.title || query).slice(0, 80),
          imageUrl: r.url!,
          thumbnailUrl: r.thumbnail || r.url!,
          sourceName: `Openverse · ${r.source || 'CC 图库'}`,
          sourceUrl: r.foreign_landing_url || r.url!,
          tags: (r.tags || [])
            .map((t) => t.name || '')
            .filter(Boolean)
            .slice(0, 4)
        }))
    } catch {
      return []
    }
  }

  private async searchWikimedia(query: string): Promise<WebReferenceCandidate[]> {
    try {
      const url =
        `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
        `&gsrsearch=${encodeURIComponent(query)}&gsrlimit=10&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=900&format=json`
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'AE-Studio/0.1 (Offline Event Workspace)' },
        signal: AbortSignal.timeout(10000)
      })
      if (!resp.ok) return []

      const data = (await resp.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              pageid?: number
              title?: string
              imageinfo?: Array<{
                url?: string
                thumburl?: string
                descriptionurl?: string
                mime?: string
              }>
            }
          >
        }
      }

      const pages = Object.values(data.query?.pages || {})
      return pages
        .filter((p) => {
          const mime = p.imageinfo?.[0]?.mime || ''
          return mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp'
        })
        .slice(0, 9)
        .map((p, idx) => {
          const info = p.imageinfo![0]
          const cleanTitle = (p.title || query).replace(/^File:/i, '').replace(/\.[^.]+$/, '')
          return {
            id: `wm-${p.pageid || idx}`,
            title: cleanTitle.slice(0, 80),
            imageUrl: info.thumburl || info.url || '',
            thumbnailUrl: info.thumburl || info.url || '',
            sourceName: 'Wikimedia Commons',
            sourceUrl: info.descriptionurl || info.url || '',
            tags: query.split(' ').slice(0, 3)
          }
        })
        .filter((c) => Boolean(c.imageUrl))
    } catch {
      return []
    }
  }

  public async downloadImageToAssets(
    projectSlug: string,
    assetsDir: string,
    imageUrl: string
  ): Promise<{ localImagePath: string; localAssetUrl: string } | null> {
    if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) return null
    try {
      const resp = await fetch(imageUrl, {
        headers: { 'User-Agent': 'AE-Studio/0.1' },
        signal: AbortSignal.timeout(12000)
      })
      if (!resp.ok) return null

      const ct = (resp.headers.get('content-type') || '').toLowerCase()
      if (!ct.startsWith('image/')) return null

      const buf = Buffer.from(await resp.arrayBuffer())
      if (buf.length < 1024 || buf.length > 15 * 1024 * 1024) return null

      const ext = ct.includes('png')
        ? '.png'
        : ct.includes('webp')
          ? '.webp'
          : ct.includes('gif')
            ? '.gif'
            : '.jpg'
      const hash = crypto.createHash('sha1').update(imageUrl).digest('hex').slice(0, 12)
      const fileName = `ref-${hash}${ext}`

      fs.mkdirSync(assetsDir, { recursive: true })
      const localImagePath = path.join(assetsDir, fileName)
      fs.writeFileSync(localImagePath, buf)

      return {
        localImagePath,
        localAssetUrl: `ae-asset://local/${encodeURIComponent(projectSlug)}/${encodeURIComponent(fileName)}`
      }
    } catch {
      return null
    }
  }

  public async enrichReferencesWithVisuals(
    projectSlug: string,
    assetsDir: string,
    references: ReferenceItem[],
    topicHint: string
  ): Promise<ReferenceItem[]> {
    const updated: ReferenceItem[] = []
    const usedUrls = new Set<string>()

    for (const ref of references) {
      if (ref.localImagePath && fs.existsSync(ref.localImagePath)) {
        updated.push(ref)
        continue
      }

      // 1. Try downloading explicit imageUrl if provided by Agent
      if (ref.imageUrl) {
        const dl = await this.downloadImageToAssets(projectSlug, assetsDir, ref.imageUrl)
        if (dl) {
          updated.push({
            ...ref,
            localImagePath: dl.localImagePath,
            localAssetUrl: dl.localAssetUrl
          })
          continue
        }
      }

      // 2. Auto-search matching architectural/event photography
      const searchHint = `${ref.title} ${ref.tags.join(' ')} ${topicHint}`
      let candidates = await this.searchWebReferences(searchHint)
      if (candidates.length === 0) {
        candidates = await this.searchWebReferences(getCategoryFallbackQuery(ref.category))
      }

      const pick = candidates.find((c) => !usedUrls.has(c.imageUrl)) || candidates[0]
      if (pick) {
        usedUrls.add(pick.imageUrl)
        const dl = await this.downloadImageToAssets(
          projectSlug,
          assetsDir,
          pick.thumbnailUrl || pick.imageUrl
        )
        if (dl) {
          updated.push({
            ...ref,
            imageUrl: pick.imageUrl,
            sourceUrl: ref.sourceUrl || pick.sourceUrl,
            localImagePath: dl.localImagePath,
            localAssetUrl: dl.localAssetUrl
          })
          continue
        }
      }

      updated.push(ref)
    }

    return updated
  }
}
