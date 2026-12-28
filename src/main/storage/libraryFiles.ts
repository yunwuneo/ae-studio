import { createHash, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { MAX_RASTER_BYTES, RASTER_MIME_TYPES } from '../research/safeFetch'
import { LIBRARY_DOCUMENT_MIME_TYPES } from '../parsers/briefParser'
import type { LibraryAttachment } from '../../shared/types'

export const LIBRARY_ASSET_NAMESPACE = '__library__'
export const CLIENT_ASSET_NAMESPACE = '__clients__'
export const MAX_DOCUMENT_BYTES = 100 * 1024 * 1024
export type LibraryBucket = LibraryAttachment['storageBucket']

export function isSinglePathSegment(segment: string): boolean {
  return Boolean(typeof segment === 'string' && segment && segment !== '.' && segment !== '..' && !/[\/\\\x00-\x1f\x7f-\x9f]/.test(segment) &&
    (process.platform !== 'win32' || !/[:*?"<>|]|[. ]$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment)))
}

function isContained(root: string, target: string): boolean {
  const normalize = process.platform === 'win32' ? (value: string) => value.toLowerCase() : (value: string) => value
  const relative = path.relative(normalize(root), normalize(target))
  return Boolean(relative && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
}

export function resolveContainedFile(rootDir: string, fileName: string): string | null {
  if (!isSinglePathSegment(fileName)) return null
  try {
    const root = fs.realpathSync(rootDir)
    const candidate = path.join(root, fileName)
    if (!fs.lstatSync(candidate).isFile()) return null
    const target = fs.realpathSync(candidate)
    return isContained(root, target) ? target : null
  } catch {
    return null
  }
}

export function resolveContainedDirectory(rootDir: string, directory: string): string | null {
  if (!isSinglePathSegment(directory)) return null
  try {
    const root = fs.realpathSync(rootDir)
    const candidate = path.join(root, directory)
    if (!fs.lstatSync(candidate).isDirectory()) return null
    const target = fs.realpathSync(candidate)
    return isContained(root, target) ? target : null
  } catch {
    return null
  }
}

export function safeLibraryFileName(bucket: LibraryBucket, fileName: string): boolean {
  const suffix = path.extname(fileName).toLowerCase()
  const allowed = bucket === 'media' ? RASTER_MIME_TYPES : LIBRARY_DOCUMENT_MIME_TYPES
  return isSinglePathSegment(fileName) && allowed.has(suffix)
}

export function assetUrl(namespace: string, fileName: string): string {
  return `ae-asset://local/${encodeURIComponent(namespace)}/${encodeURIComponent(fileName)}`
}

export function writeContentAddressedRaster(
  directory: string,
  ext: string,
  input: Buffer
): { fileName: string; sha256: string; sizeBytes: number; filePath: string } {
  if (!RASTER_MIME_TYPES.has(`.${ext}`)) throw new Error('不支持此图片格式')
  if (input.length > MAX_RASTER_BYTES) throw new Error('图片大于 10 MB')
  const sha256 = createHash('sha256').update(input).digest('hex')
  const fileName = `img-${sha256.slice(0, 16)}.${ext}`
  const filePath = path.join(directory, fileName)
  const existing = resolveContainedFile(directory, fileName)
  if (existing) {
    if (!readLibraryImageFile(existing, true).equals(input)) throw new Error('资产文件名与现有文件冲突')
    return { fileName, sha256, sizeBytes: input.length, filePath }
  }

  const temp = path.join(directory, `${randomUUID()}.tmp`)
  try {
    fs.writeFileSync(temp, input, { flag: 'wx' })
    fs.renameSync(temp, filePath)
    return { fileName, sha256, sizeBytes: input.length, filePath }
  } finally {
    fs.rmSync(temp, { force: true })
  }
}

async function withDocumentSource<T>(
  sourcePath: string,
  read: (source: fs.promises.FileHandle) => Promise<T>,
  noFollow = false
): Promise<T> {
  const flags = fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | (noFollow ? fs.constants.O_NOFOLLOW : 0)
  const source = await fs.promises.open(sourcePath, flags)
  try {
    const stat = await source.stat()
    if (!stat.isFile()) throw new Error('只支持导入普通文件')
    if (stat.size > MAX_DOCUMENT_BYTES) throw new Error('文档大于 100 MB')
    return await read(source)
  } finally {
    await source.close()
  }
}

export async function archiveLibraryDocument(
  directory: string,
  ext: string,
  input: string,
  reserve: (fileName: string) => void
) {
  if (!LIBRARY_DOCUMENT_MIME_TYPES.has(`.${ext}`)) throw new Error('不支持此文档格式')
  const temp = path.join(directory, `${randomUUID()}.tmp`)
  const hash = createHash('sha256')
  let sizeBytes = 0
  try {
    await withDocumentSource(input, async (source) => {
      await pipeline(
        source.createReadStream({ autoClose: false }),
        new Transform({
          transform(chunk: Buffer, _encoding, callback) {
            sizeBytes += chunk.length
            if (sizeBytes > MAX_DOCUMENT_BYTES) return callback(new Error('文档大于 100 MB'))
            hash.update(chunk)
            callback(null, chunk)
          }
        }),
        fs.createWriteStream(temp, { flags: 'wx' })
      )
    })
    const sha256 = hash.digest('hex')
    const fileName = `doc-${sha256.slice(0, 16)}.${ext}`
    const filePath = path.join(directory, fileName)
    reserve(fileName)
    try {
      await fs.promises.link(temp, filePath)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      if (!resolveContainedFile(directory, fileName)) throw new Error('资产文件名与现有文件冲突')
      const existingHash = await withDocumentSource(filePath, async (source) => {
        const digest = createHash('sha256')
        let size = 0
        for await (const chunk of source.createReadStream({ autoClose: false })) {
          size += chunk.length
          if (size > MAX_DOCUMENT_BYTES) throw new Error('文档大于 100 MB')
          digest.update(chunk)
        }
        return digest.digest('hex')
      }, true)
      if (existingHash !== sha256) throw new Error('资产文件名与现有文件冲突')
    }
    return { fileName, sha256, sizeBytes, filePath }
  } finally {
    await fs.promises.rm(temp, { force: true })
  }
}

export function readLibraryImageFile(filePath: string, noFollow = false): Buffer {
  const fd = fs.openSync(filePath, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | (noFollow ? fs.constants.O_NOFOLLOW : 0))
  try {
    const stat = fs.fstatSync(fd)
    if (!stat.isFile() || stat.size > MAX_RASTER_BYTES) throw new Error('图片必须是 10 MB 以内的普通文件')
    const buffer = Buffer.allocUnsafe(stat.size + 1)
    let offset = 0
    while (offset < buffer.length) {
      const count = fs.readSync(fd, buffer, offset, buffer.length - offset, null)
      if (!count) break
      offset += count
    }
    if (offset !== stat.size) throw new Error('读取图片时文件大小发生变化')
    return buffer.subarray(0, offset)
  } finally {
    fs.closeSync(fd)
  }
}
