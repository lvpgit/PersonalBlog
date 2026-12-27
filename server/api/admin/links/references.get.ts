import { articleParts, internalLinks } from '~/utils/markdown'
import { affectedLinks, referencesTo, type ReferenceReport, type ReferenceSource, type SiteReference } from '~/utils/references'
import { publicSite } from '#shared/utils/publicSite'

interface Source extends Omit<ReferenceSource, 'links'> {
  changedAt: number
}

// 每次先按作者会话读取公开目录。进程内只复用同一版本的解析结果，不缓存正文或目标状态。
let index = new Map<string, SiteReference[]>()

export default defineEventHandler(async (event): Promise<ReferenceReport> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const config = useRuntimeConfig(event)
  const origin = getRequestURL(event).origin
  const site = publicSite(config.public, origin).origin
  const read = $fetch.create({
    baseURL: config.apiBase,
    headers: { cookie: getRequestHeader(event, 'cookie') ?? '' },
    retry: 0,
    onResponseError({ response }) {
      throw createError({ statusCode: response.status })
    },
  })
  const api = '/api/admin/links/sources'
  const catalog = await read<Source[]>(api)
  const key = (post: Source) => [origin, site, post.id, post.changedAt].join('|')
  const next = new Map<string, SiteReference[]>()
  const changed = catalog.filter(post => {
    const links = index.get(key(post))
    if (links) next.set(key(post), links)
    return !links
  })
  for (let i = 0; i < changed.length; i += 16) {
    const ids = changed.slice(i, i + 16).map(post => post.id).join(',')
    const posts = await read<(Source & { body: string })[]>(api, { query: { ids } })
    for (const post of posts) {
      const links = internalLinks(articleParts(post.body).links, origin, site)
      next.set(key(post), links.map(({ path, label, line, occurrence }) => ({ path, label, line, occurrence })))
    }
  }

  const sources = catalog.map(post => {
    const links = next.get(key(post))
    if (!links) throw createError({ statusCode: 409, message: '检查期间公开内容发生变化，请重新检查。' })
    return { id: post.id, title: post.title, project: post.project, seriesId: post.seriesId, links }
  })
  index = next
  const { target, impact, hide } = getQuery(event)
  const total = sources.length
  if (typeof impact === 'string') return { total, sources: affectedLinks(sources, impact, hide === 'true') }
  if (typeof target === 'string') return { total, sources: referencesTo(sources, new Set([target])) }
  return { total, sources: sources.filter(source => source.links.length) }
})
