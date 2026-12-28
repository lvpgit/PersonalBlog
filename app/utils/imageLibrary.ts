export interface ImageUsage {
  kind: 'logo' | 'avatar' | 'cover' | 'diagram' | 'article' | 'draft' | 'withdrawn' | 'history' | 'draftHistory'
  target: string
  title: string
  visible: boolean
  trashed: boolean
  revisionId: number
  version: number
}

export interface LibraryImage {
  url: string
  name: string
  bytes: number
  uploadedAt: number
  version: number
  trashedAt: number | null
  usages: ImageUsage[]
}

export interface ImageUpload {
  url: string
  reused?: boolean
  visible?: boolean
}

export interface ImageCache {
  files: number
  bytes: number
}

export function reuseMessage(...results: ImageUpload[]) {
  const reused = results.filter(image => image.reused)
  if (!reused.length) return ''
  const visible = reused.filter(image => image.visible).length
  if (reused.length === 1) return visible ? '已复用图库中的图片，原地址当前公开。' : '已复用图库中的图片，当前仅自己可见。'
  return `已复用 ${reused.length} 张图片，` + (visible ? `其中 ${visible} 张当前公开。` : '当前均仅自己可见。')
}

export function storageSummary(images: LibraryImage[]) {
  const referenced = { count: 0, bytes: 0 }
  const unused = { count: 0, bytes: 0 }
  const trash = { count: 0, bytes: 0 }
  for (const image of images) {
    const group = image.trashedAt ? trash : image.usages.length ? referenced : unused
    group.count++
    group.bytes += image.bytes
  }
  return { referenced, unused, trash, originals: referenced.bytes + unused.bytes + trash.bytes }
}

export interface GallerySelection {
  items: LibraryImage[]
  index: number
}

export const imageScopes = ['全部用途', '文章配图', '项目图片', '头像与标志', '历史版本'] as const
export type ImageScope = typeof imageScopes[number]

export function imageScopeMatches(image: LibraryImage, scope: ImageScope) {
  if (scope === '全部用途') return true
  return image.usages.some(({ kind }) => {
    switch (scope) {
      case '文章配图': return kind === 'article' || kind === 'draft' || kind === 'withdrawn'
      case '项目图片': return kind === 'cover' || kind === 'diagram'
      case '头像与标志': return kind === 'avatar' || kind === 'logo'
      case '历史版本': return kind === 'history' || kind === 'draftHistory'
    }
  })
}

export function imageStatus(image: LibraryImage) {
  if (!image.usages.length) return '未引用'
  return image.usages.some(use => use.visible) ? '公开引用' : '仅私有引用'
}

export function usageCount(image: LibraryImage) {
  const count = image.usages.length
  const visible = image.usages.filter(u => u.visible).length
  if (!count) return '未引用'
  if (visible && visible < count) return '公开 ' + visible + ' 处 · 共 ' + count + ' 处'
  return imageStatus(image) + ' · ' + count + ' 处'
}

export function imageName(image: LibraryImage) {
  if (image.url === '/api/media/' + image.name) return '旧图片 · ' + image.name.slice(0, 8) + image.name.slice(-4)
  return image.name
}

export function imageMatches(image: LibraryImage, query: string) {
  const word = query.trim().toLowerCase()
  return !word || [imageName(image), image.url, ...image.usages.map(u => u.title)]
    .some(text => text.toLowerCase().includes(word))
}

export function imageSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 ** 3) return (bytes / 1024 ** 2).toFixed(1) + ' MB'
  return (bytes / 1024 ** 3).toFixed(1) + ' GB'
}

export function usageLabel(use: ImageUsage) {
  const labels = {
    logo: '站点标志', avatar: '个人头像', cover: '项目封面', diagram: '架构图',
    article: '发布稿', draft: '草稿', withdrawn: '已撤回', history: '第 ' + use.version + ' 版', draftHistory: '草稿 ' + use.version,
  }
  return use.trashed ? '回收站 · ' + labels[use.kind] : labels[use.kind]
}

export function usagePath(use: ImageUsage) {
  if (use.trashed) return '/admin?trash=' + use.target
  if (use.kind === 'logo') return '/admin/settings'
  if (use.kind === 'avatar') return '/admin/profile'
  if (use.kind === 'cover' || use.kind === 'diagram') return '/admin/projects?edit=' + use.target
  const editor = '/admin/write/' + use.target
  if (use.kind === 'draft') return editor
  return editor + '?history=1' + (use.revisionId ? '&version=' + use.revisionId : '')
}
