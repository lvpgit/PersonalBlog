export interface Article {
  id: string
  title: string
  summary: string
  date: string
  tags: string[]
  project?: string
  seriesId?: string
  body: string
  pinned?: boolean
  featured?: boolean
  withdrawn?: boolean
}

export type ArticleSummary = Omit<Article, 'body'> & { snippet?: string, purgeAt?: number }

export type ArticleLink = Pick<Article, 'id' | 'title' | 'date'>

export interface Series {
  id: string
  name: string
  summary: string
}

export interface ManagedSeries extends Series {
  revision: number
}

export interface SeriesSummary extends Series {
  total: number
  latest: string
}

export interface SeriesDetail extends Series {
  chapters: (ArticleLink & { summary: string })[]
}

export interface ArticleNavigation {
  series?: { name: string, number: number, total: number } | null
  previous: ArticleLink | null
  next: ArticleLink | null
}

export interface ArticleDetail extends Article, ArticleNavigation {
  projectLead: ArticleLink | null
}

export interface ArticlePage {
  items: ArticleSummary[]
  total: number
  page: number
  pageSize: number
}

export type StudioStatus = 'all' | 'draft' | 'published' | 'withdrawn' | 'trash'

export interface StudioPage {
  items: Entry<ArticleSummary>[]
  total: number
  page: number
  pageSize: number
  counts: Record<StudioStatus | 'visible' | 'pinned' | 'featured', number>
  tags: string[]
}

export type ManagedChapter = Pick<Article, 'id' | 'title' | 'project' | 'withdrawn'>

export interface ArticleArchive {
  years: { year: number, total: number }[]
  year: number
  items: ArticleLink[]
}

export interface RevisionSummary {
  id: number
  publishedAt: number | null
  savedAt: number | null
  title: string
  project: string | null
  projectName: string | null
  seriesId: string | null
  seriesName: string | null
}

export interface Entry<T = Article> {
  published?: T
  draft?: T
  seriesPosition?: number
  changedAt: number
}

export function localDate(now: Date) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function readMinutes(body: string) {
  return Math.max(1, Math.ceil(body.replace(/\s/g, '').length / 320))
}

export function compactDate(date: string) {
  return date.slice(5).replace('-', '.')
}
