import type { LibraryItem, Project, ReferenceItem } from '@shared/types'
import { isPublicHttpHost, parseHttpUrl } from '@shared/publicHttpUrl'

export interface LibraryEntry {
  key: string
  item: LibraryItem
  pending?: { project: Project; referenceId: string }
}

export const originKey = (projectId: string, referenceId: string): string =>
  JSON.stringify([projectId, referenceId])

export function libraryEntries(items: LibraryItem[], projects: Project[]): LibraryEntry[] {
  const origins = new Set(items.flatMap(({ originRef }) =>
    originRef ? [originKey(originRef.projectId, originRef.referenceId)] : []
  ))
  const pending = projects.flatMap((project) => project.references.flatMap((ref): LibraryEntry[] => {
    const key = originKey(project.id, ref.id)
    if (ref.libraryItemId || origins.has(key)) return []
    return [{
      key: `reference:${key}`,
      pending: { project, referenceId: ref.id },
      item: {
        id: ref.id,
        kind: (ref.libraryKind === 'document' ? undefined : ref.libraryKind) ?? (ref.type === 'ai_concept' ? 'image'
          : ref.sourceUrl ? 'web_link'
          : referenceImageSources(ref).length ? 'image' : 'note'),
        captureSource: 'project_ref',
        title: ref.title,
        description: '',
        category: ref.category,
        eventTypes: [project.eventType],
        tags: ref.tags,
        highlights: ref.highlights,
        summaryNotes: ref.notes ?? '',
        thoughtLog: [],
        sourceName: ref.sourceName,
        sourceUrl: ref.sourceUrl,
        webFetchStatus: 'none',
        webFetchNote: '',
        imageUrl: ref.imageUrl,
        coverFileName: '',
        localAssetUrl: ref.localAssetUrl,
        localImagePath: ref.localImagePath,
        extractedExcerpt: '',
        linkedClientIds: project.clientId ? [project.clientId] : [],
        brandName: ref.brandName ?? '',
        linkedProjectIds: [project.id],
        isStarred: ref.isStarred,
        accentGradient: ref.accentGradient,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt
      }
    }]
  }))
  return [...items.map((item) => ({ key: item.id, item })), ...pending]
}

export function matchesAsset(item: LibraryItem, query: string): boolean {
  const text = query.trim().toLocaleLowerCase()
  return !text || [
    item.title, item.brandName, item.description, item.sourceName, item.summaryNotes,
    item.extractedExcerpt, ...item.tags, ...item.highlights, ...item.thoughtLog.map((thought) => thought.content)
  ].some((field) => field.toLocaleLowerCase().includes(text))
}

export function assetCovers(item: Pick<LibraryItem, 'localAssetUrl'>): string[] {
  return /^ae-asset:\/\//i.test(item.localAssetUrl) ? [item.localAssetUrl] : []
}

export function referenceImageSources(reference: ReferenceItem): string[] {
  if (reference.localAssetUrl) return assetCovers(reference)
  return isReferenceImageSource(reference.imageUrl) ? [reference.imageUrl] : []
}

export function isReferenceImageSource(value: string): boolean {
  if (/^ae-asset:\/\//i.test(value)) return true
  const url = /^https?:\/\//i.test(value) ? parseHttpUrl(value) : null
  return url !== null && isPublicHttpHost(url.hostname)
}

export function projectZones(project: Project) {
  return (project.strategies.find((direction) => direction.isPrimary) ?? project.strategies[0])?.spatialZones ?? []
}

export function httpUrl(value: string): string | undefined {
  const text = value.trim()
  if (!text || text.length > 2048 || /\s/.test(text) || !/^https?:\/\//i.test(text)) return
  try {
    const url = new URL(text)
    if (url.hostname && !url.username && !url.password) return text
  } catch {
    return
  }
}
