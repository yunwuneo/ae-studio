import type { LibraryItem } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { notifyError } from './capture'
import { httpUrl } from './libraryModel'

export async function openAssetFile(item: LibraryItem, reveal = false): Promise<void> {
  const store = useWorkspaceStore.getState()
  const target = item.attachment ? 'attachment' : 'cover'
  try {
    const result = await (reveal ? store.revealLibraryItemFile : store.openLibraryItemFile)(item.id, target)
    if (!result.ok) store.notify('无法访问本地原文件', 'error')
  } catch (error) {
    notifyError(error, '无法访问本地原文件')
  }
}

export async function openAssetSource(sourceUrl: string): Promise<void> {
  const url = httpUrl(sourceUrl)
  if (!url) return
  try {
    await window.aeStudio.openExternal(url)
  } catch (error) {
    notifyError(error, '无法打开来源链接')
  }
}
