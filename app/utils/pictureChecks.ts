import type { SiteReference } from './references'

export interface PictureReference {
  line: number
  label: string
  path: string
  kind: 'upload' | 'local' | 'asset' | 'external' | 'embedded'
  url?: string
}

export interface PictureReport {
  total: number
  sources: { id: string, title: string, version: number, images: PictureReference[] }[]
}

export interface CheckRow extends SiteReference {
  id: string
  title: string
  version?: number
  issue?: string
  skipped?: string
  result?: string
}

export function pictureIssue(image: PictureReference, state?: string) {
  if (image.kind === 'local') return image.path ? '本机或相对路径' : '缺少图片地址'
  if (image.kind !== 'upload') return
  if (state === 'trash') return '已在回收站'
  if (state === 'missing') return '原图不存在'
}

// 由浏览器实际解码，外站不需要支持 HEAD 或跨域读取。
export function inspectImage(src: string, signal?: AbortSignal) {
  return new Promise<string>(resolve => {
    const image = new Image()
    image.referrerPolicy = 'no-referrer'
    function done(issue: string) {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      resolve(issue)
    }
    function cancel() {
      done('加载中止')
      image.removeAttribute('src')
    }
    const timer = window.setTimeout(() => {
      done('加载超时')
      image.removeAttribute('src')
    }, 5000)
    image.onload = () => done('')
    image.onerror = () => done('加载失败')
    signal?.addEventListener('abort', cancel, { once: true })
    image.src = src
  })
}

// 同一地址只请求一次。限制同时解码的图片数，离开页面后不再派发请求。
export async function checkPictureUrls(
  images: PictureReference[], signal: AbortSignal, progress?: (done: number, total: number) => void, load = inspectImage,
) {
  signal.throwIfAborted()
  const urls = new Set(images.flatMap(image => image.url ? [image.url] : []))
  const pending = urls.values()
  if (urls.size) progress?.(0, urls.size)
  const results = new Map<string, string>()
  async function checkNext() {
    for (const url of pending) {
      signal.throwIfAborted()
      results.set(url, await load(url, signal))
      if (!signal.aborted) progress?.(results.size, urls.size)
    }
  }
  await Promise.all(Array.from({ length: 4 }, checkNext))
  signal.throwIfAborted()
  return results
}

export function pictureRows(report: PictureReport, states: Record<string, string>, loaded: Map<string, string>): CheckRow[] {
  return report.sources.flatMap(({ id, title, version, images }) => images.map((image, index) => {
    const { label, line, path, kind, url } = image
    const skipped = kind === 'embedded' ? '内嵌图片' : kind === 'external' && !url ? '外站未检查' : undefined
    const issue = pictureIssue(image, states[path]) || (url ? loaded.get(url) : undefined)
    return { id, title, version, occurrence: index + 1, label, line, path, issue, skipped,
      result: kind === 'upload' ? '原图存在' : '加载正常' }
  }))
}
