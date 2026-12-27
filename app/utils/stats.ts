export interface VisitDay {
  date: string
  views: number
  articleViews: number
  projectViews: number
  visitors: number | null
  about: number
  downloads: number
}

export type ViewMetric = 'views' | 'articleViews' | 'projectViews'

export interface VisitRank {
  id: string
  title: string
  views: number
  previousViews: number
}

export interface StatsOverview {
  total: number
  days: VisitDay[]
  previousDays: VisitDay[]
  articles: VisitRank[]
  projects: VisitRank[]
}

// UV 开启前已有的浏览和下载也能证明这一天存在记录。
export function visitRecorded(day: VisitDay) {
  return day.visitors != null || day.views > 0 || day.downloads > 0
}

function viewTotals(days: VisitDay[]) {
  const sum = (key: ViewMetric) => days.reduce((n, day) => n + day[key], 0)
  return { views: sum('views'), articleViews: sum('articleViews'), projectViews: sum('projectViews') }
}

export function visitSummary({ days, total }: StatsOverview) {
  const samples = days.flatMap(day => day.visitors == null ? [] : [day.visitors])
  return {
    todayVisitors: days.at(-1)!.visitors,
    sampledDays: samples.length,
    dailyAverage: samples.length ? samples.reduce((sum, n) => sum + n, 0) / samples.length : null,
    today: days.at(-1)!.views, yesterday: days.at(-2)!.views,
    week: days.slice(-7).reduce((n, day) => n + day.views, 0), total,
    ...viewTotals(days),
    about: days.reduce((n, day) => n + day.about, 0),
    downloads: days.reduce((n, day) => n + day.downloads, 0),
  }
}

export function previousTotals({ days, previousDays }: StatsOverview) {
  return days.every(visitRecorded) && previousDays.every(visitRecorded) ? viewTotals(previousDays) : null
}

export function visitChange(views: number, previous: number) {
  const diff = views - previous
  if (!diff) return '持平'
  if (!previous) return '+' + visitCount(views) + ' 次'
  const percent = Math.abs(diff) * 100 / previous
  const value = percent < 0.1 ? '<0.1' : percent.toLocaleString('zh-CN', { maximumFractionDigits: 1 })
  return (diff > 0 ? '增长 ' : '下降 ') + value + '%'
}

export const visitDate = (date: string) => date.slice(5).replace('-', '/')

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
