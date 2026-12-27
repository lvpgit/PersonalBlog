import type { ImageDestination } from './markdown'

const MB = 1024 * 1024
const zipLimit = 200 * MB
const markdown = /\.(?:md|markdown)$/i
const photo = /\.(?:jpe?g|png|gif)$/i

function archivePath(name: string) {
  return name.normalize().replaceAll('\\', '/').split('/').filter(part => part && part !== '.').join('/')
}

function relativePath(notePath: string, src: string) {
  const parts = notePath.split('/').slice(0, -1)
  let path
  try {
    path = decodeURIComponent(src.split(/[?#]/, 1)[0]!)
  } catch {
    return
  }
  for (const part of archivePath(path).split('/')) {
    if (part === '..') {
      if (!parts.length) return
      parts.pop()
    } else parts.push(part)
  }
  return parts.join('/')
}

interface ArchiveImage {
  key: string
  file: File
}

export function matchImages(path: string, links: ImageDestination[], files: Map<string, ArchiveImage>) {
  const images: (ArchiveImage & Pick<ImageDestination, 'start' | 'end'>)[] = []
  const missing: ImageDestination[] = []
  const lookup = (src: string) => files.get(relativePath(path, src) ?? '')
  for (const link of links) {
    if (/^(?:\/|https?:|data:|#)/i.test(link.src)) continue
    // Windows 路径中的反斜杠有时会被 Markdown 当作转义符。
    const image = lookup(link.src) ?? lookup(link.raw)
    if (image) images.push({ start: link.start, end: link.end, ...image })
    else missing.push(link)
  }
  return { images, missing }
}

class ArchiveError extends Error {}

// fflate 的 filter 按中央目录顺序调用，只提供大小和压缩方式。
// 校验值从中央目录读取，兼容本站导出时先写原图、再写 CRC 的流式 ZIP。
function zipHeaders(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const word = (offset: number) => view.getUint16(offset, true)
  const dword = (offset: number) => view.getUint32(offset, true)
  let end = data.byteLength - 22
  const limit = Math.max(0, end - 0xffff)
  while (end >= limit && dword(end) !== 0x06054b50) end--
  if (end < limit || word(end + 8) === 0xffff || dword(end + 16) === 0xffffffff) {
    throw new ArchiveError('无法读取 ZIP，请使用普通的非分卷 ZIP。')
  }
  let offset = dword(end + 16)
  return () => {
    const start = offset
    if (dword(start) !== 0x02014b50) throw new ArchiveError('ZIP 目录不完整，请重新打包。')
    offset += 46 + word(start + 28) + word(start + 30) + word(start + 32)
    return { encrypted: word(start + 8) & 1, crc: dword(start + 16) }
  }
}

export async function readMarkdownArchive(file: File) {
  if (file.size > zipLimit) throw new ArchiveError('ZIP 不能超过 200 MB，请分批导入。')
  const { unzipSync, ZipPassThrough } = await import('fflate')
  const data = new Uint8Array(await file.arrayBuffer())
  const nextHeader = zipHeaders(data)
  const headers = new Map<string, { size: number, crc: number }>()
  let total = 0

  // 在解压前按目录里的大小筛选。只在内存中读取文章和配图，不把压缩包写到服务器。
  let entries
  try {
    entries = unzipSync(data, {
      filter({ name, originalSize, size, compression }) {
        const { encrypted, crc } = nextHeader()
        if (!markdown.test(name) && !photo.test(name)) return false
        const path = archivePath(name)
        if (/(^|\/)(__MACOSX\/|\._)/.test(path)) return false
        if (/^(?:[\\/]|[a-z]:)/i.test(name) || path.split('/').includes('..') || name.includes('\0')) {
          throw new ArchiveError('ZIP 中有无效路径，请使用相对路径重新打包。')
        }
        if (encrypted) throw new ArchiveError('请使用未加密的 ZIP。')
        if (headers.has(path)) throw new ArchiveError('ZIP 中有重名文件，请检查 ' + path)
        if (compression === 0 && size !== originalSize) throw new ArchiveError('文件大小异常，请检查 ' + path)
        const limit = markdown.test(path) ? 4 : 5
        if (originalSize > limit * MB) throw new ArchiveError(path + ' 超过 ' + limit + ' MB。')
        total += originalSize
        if (total > zipLimit || headers.size >= 2000) throw new ArchiveError('解压后文章和图片超过 200 MB 或 2000 个文件，请分批导入。')
        headers.set(path, { size: originalSize, crc })
        return true
      },
    })
  } catch (e) {
    if (e instanceof ArchiveError) throw e
    throw new ArchiveError('无法读取 ZIP，请检查文件是否完整并使用未加密的压缩包。')
  }

  const notes: { path: string, file: File }[] = []
  const images = new Map<string, ArchiveImage>()
  for (const [name, content] of Object.entries(entries)) {
    const path = archivePath(name)
    const header = headers.get(path)!
    const check = new ZipPassThrough(name)
    check.ondata = () => {}
    check.push(content, true)
    if (content.byteLength !== header.size || (check.crc >>> 0) !== header.crc) {
      throw new ArchiveError('ZIP 文件校验失败，请重新打包 ' + path)
    }
    const filename = path.slice(path.lastIndexOf('/') + 1)
    const bytes = content as Uint8Array<ArrayBuffer>
    if (markdown.test(path)) {
      notes.push({ path, file: new File([bytes], filename) })
    } else {
      const digest = await crypto.subtle.digest('SHA-256', bytes)
      const type = /\.png$/i.test(path) ? 'image/png' : /\.gif$/i.test(path) ? 'image/gif' : 'image/jpeg'
      images.set(path, { key: String(new Uint8Array(digest)), file: new File([bytes], filename, { type }) })
    }
  }
  if (!notes.length) throw new ArchiveError('ZIP 中找不到 .md 或 .markdown 文章。')
  return { notes, images }
}
