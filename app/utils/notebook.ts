export interface Article {
  id: string
  title: string
  summary: string
  date: string
  tags: string[]
  project?: string
  body: string
  pinned?: boolean
  featured?: boolean
  withdrawn?: boolean
}

export type ArticleSummary = Omit<Article, 'body'>

export type ArticleLink = Pick<Article, 'id' | 'title' | 'date'>

export interface ArticleDetail extends Article {
  previous: ArticleLink | null
  next: ArticleLink | null
  projectLead: ArticleLink | null
}

export interface ArticlePage {
  items: ArticleSummary[]
  total: number
  page: number
  pageSize: number
}

export interface ArticleArchive {
  years: { year: number, total: number }[]
  year: number
  items: ArticleLink[]
}

export interface RevisionSummary {
  id: number
  publishedAt: number | null
  title: string
  project: string | null
  projectName: string | null
}

export interface Entry<T = Article> {
  published?: T
  draft?: T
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
