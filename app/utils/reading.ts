import type { SeriesDetail } from './notebook'

const articleKey = (id: string) => 'personal-blog:reading:' + id
const seriesKey = (id: string) => 'personal-blog:series:' + id

export function readingInset() {
  const style = getComputedStyle(document.documentElement)
  return parseFloat(style.getPropertyValue('--nav-height')) + parseFloat(style.getPropertyValue('--tools-height'))
}

export function readSetting(key: string) {
  try { return localStorage.getItem(key) }
  catch { return null }
}

export function saveSetting(key: string, value: number | string) {
  try {
    if (value) localStorage.setItem(key, String(value))
    else localStorage.removeItem(key)
  } catch {
    // 禁用网站存储时，字号和进度仅在当前页生效。
  }
}

export function readingPosition(id: string) {
  const value = Number(readSetting(articleKey(id)))
  const percent = Math.round(value)
  return value === 100 || (percent >= 8 && percent < 95) ? value : 0
}

export function rememberReading(id: string, position: number, seriesId?: string) {
  const percent = Math.round(position)
  if (percent < 8) return
  // 保留旧版的精确百分比。只有专栏需要区分已读和未读。
  saveSetting(articleKey(id), percent < 95 ? position : seriesId ? 100 : 0)
  if (seriesId) saveSetting(seriesKey(seriesId), id)
}

export function seriesProgress(series: SeriesDetail) {
  const positions = series.chapters.map(post => Math.round(readingPosition(post.id)))
  if (!positions.some(Boolean)) return

  // 上次读到的位置以当前公开目录为准，目录重排后仍指向同一篇文章。
  const lastId = readSetting(seriesKey(series.id))
  const last = series.chapters.findIndex(post => post.id === lastId)
  const next = positions[last]
    ? positions.findIndex((p, index) => index >= last && p < 100)
    : positions.findIndex(p => p > 0 && p < 100)
  const completed = positions.filter(p => p === 100).length
  return {
    positions, completed,
    next: next >= 0 ? next : Math.max(0, positions.findIndex(p => p < 100)),
  }
}

export function clearSeriesProgress(series: SeriesDetail) {
  for (const post of series.chapters) saveSetting(articleKey(post.id), 0)
  saveSetting(seriesKey(series.id), '')
}
