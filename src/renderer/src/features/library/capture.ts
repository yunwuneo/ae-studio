import { MAX_UPLOAD_IMAGE_BYTES, type ImportLibraryFilesResult } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

export const MAX_PASTED_IMAGE_BYTES = 15 * 1024 * 1024
export const LIBRARY_FILE_ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.pdf,.pptx,.docx,.xlsx,.txt,.md'
const acceptedExtensions = new Set(LIBRARY_FILE_ACCEPT.split(','))

export function fileEntries(files: FileList | File[]) {
  return Array.from(files).flatMap((file) => {
    const path = window.aeStudio.getPathForFile(file)
    return path ? [{ path, name: file.name, file }] : []
  })
}

export function clipboardFilePaths(data: DataTransfer, platform: string): string[] {
  const filePaths = fileEntries(data.files).map(({ path }) => path)
  if (filePaths.length) return filePaths
  const text = data.getData('text/uri-list')
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'))
  if (!lines.length) return []

  const windows = platform === 'win32'
  const paths = lines.map((line) => {
    if (!/^file:\/\//i.test(line)) return ''
    let path: string
    try {
      const url = new URL(line)
      if (url.hostname || url.search || url.hash) return ''
      path = decodeURIComponent(url.pathname)
      if (windows) path = path.replace(/^\/(?=[a-z]:\/)/i, '').replaceAll('/', '\\')
    } catch {
      return ''
    }
    const absolute = windows ? /^[a-z]:[\\/]/i.test(path) : path.startsWith('/') && !path.startsWith('//')
    const extension = path.slice(path.lastIndexOf('.')).toLowerCase()
    return absolute && !/[\0\r\n]/.test(path) && acceptedExtensions.has(extension) ? path : ''
  })
  return paths.every(Boolean) ? [...new Set(paths)] : []
}

export function pastedImage(data: DataTransfer): File | undefined {
  return Array.from(data.files).find((file) => file.type.startsWith('image/')) ??
    Array.from(data.items).find((item) => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile() ??
    undefined
}

export async function imageBytes(file: File): Promise<Uint8Array> {
  if (file.size === 0) throw new Error('该图片为空')
  if (file.size > MAX_PASTED_IMAGE_BYTES) throw new Error('请选择 15 MB 以内的图片')
  if (file.size <= MAX_UPLOAD_IMAGE_BYTES) return new Uint8Array(await file.arrayBuffer())

  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 3200 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法处理图片')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9))
    if (!blob || blob.size > MAX_UPLOAD_IMAGE_BYTES) throw new Error('图片压缩后仍超过 10 MB')
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    bitmap.close()
  }
}

export function notifyError(error: unknown, fallback: string): void {
  const message = error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : ''
  useWorkspaceStore.getState().notify(message || fallback, 'error')
}

export function notifyImport(result: ImportLibraryFilesResult): void {
  if (result.canceled) return
  const dedup = result.deduplicatedIds.length
  const messages = [
    result.imported.length ? `归档 ${result.imported.length} 项` : '',
    dedup ? `${dedup} 项已在资产库` : '',
    result.failed.length ? `${result.failed.length} 项失败（${result.failed[0].fileName} · ${result.failed[0].reason}）` : ''
  ].filter(Boolean)
  useWorkspaceStore.getState().notify(
    messages.join(' · ') || '没有可归档的文件',
    result.failed.length ? 'error' : result.imported.length ? 'success' : 'info'
  )
}

export function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
}

export function isLocalPasteTarget(target: EventTarget | null): boolean {
  return isTyping(target) || (target instanceof Element && Boolean(target.closest('[data-paste-scope="local"]')))
}
