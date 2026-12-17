export interface VisitDay {
  date: string
  views: number
  about: number
  downloads: number
}

interface Rank {
  id: string
  title: string
  views: number
}

export interface StatsOverview {
  total: number
  days: VisitDay[]
  articles: Rank[]
  projects: Rank[]
}

export function visitSummary({ days, total }: StatsOverview) {
  const sum = (key: 'views' | 'about' | 'downloads', list = days) => list.reduce((n, day) => n + day[key], 0)
  return {
    today: days.at(-1)!.views, yesterday: days.at(-2)!.views,
    week: sum('views', days.slice(-7)), total,
    period: sum('views'), about: sum('about'), downloads: sum('downloads'),
  }
}

const compact = new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumSignificantDigits: 3, useGrouping: false })

export function visitCount(n: number) {
  return n < 100000 ? n.toLocaleString('zh-CN') : compact.format(n)
}

// 纵轴使用整数刻度，最多四个区间。
export function visitTicks(peak: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, peak / 4)))
  const step = [1, 2, 2.5, 5, 10].map(n => Math.ceil(n * unit)).find(n => n * 4 >= peak)!
  return Array.from({ length: Math.max(2, Math.ceil(peak / step)) + 1 }, (_, i) => i * step)
}
