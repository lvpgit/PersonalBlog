import type { ArticleImage } from './markdown'

export type ImageProblem = ArticleImage & { issue: string }
export interface ImageReport {
  total: number
  problems: ImageProblem[]
}

// 让浏览器实际解码，外站不需要支持 HEAD 或跨域读取。
function inspectImage(src: string) {
  return new Promise<string>(resolve => {
    const image = new Image()
    image.referrerPolicy = 'no-referrer'
    const timer = window.setTimeout(() => {
      resolve('加载超时')
      image.removeAttribute('src')
    }, 5000)
    image.onload = () => { clearTimeout(timer); resolve('') }
    image.onerror = () => { clearTimeout(timer); resolve('加载失败') }
    image.src = src
  })
}

export async function checkImages(images: ArticleImage[]): Promise<ImageReport> {
  const requests = new Map<string, Promise<string>>()
  const checks = await Promise.all(images.map(async image => {
    const { src, local } = image
    if (!src) return '缺少图片地址'
    if (local) return '本机或相对路径'
    if (!requests.has(src)) requests.set(src, inspectImage(src))
    return requests.get(src)!
  }))
  const problems = images.flatMap((image, i) => checks[i] ? [{ ...image, issue: checks[i]! }] : [])
  return { total: images.length, problems }
}
