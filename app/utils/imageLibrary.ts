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
  usages: ImageUsage[]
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
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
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
