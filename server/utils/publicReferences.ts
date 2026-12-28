import type { H3Event } from 'h3'
import type { ReferenceSource } from '~/utils/references'
import { publicSite } from '#shared/utils/publicSite'

interface Source extends Omit<ReferenceSource, 'links'> {
  changedAt: number
}

// 每次先按作者会话读取公开目录。进程内只复用同一版本的解析结果，不缓存正文或目标状态。
export function publicReferenceIndex<T>(parse: (body: string, origin: string, site: string) => T[]) {
  let index = new Map<string, T[]>()

  return async (event: H3Event) => {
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
    const next = new Map<string, T[]>()
    const changed = catalog.filter(post => {
      const items = index.get(key(post))
      if (items) next.set(key(post), items)
      return !items
    })
    for (let i = 0; i < changed.length; i += 16) {
      const ids = changed.slice(i, i + 16).map(post => post.id).join(',')
      const posts = await read<(Source & { body: string })[]>(api, { query: { ids } })
      for (const post of posts) {
        next.set(key(post), parse(post.body, origin, site))
      }
    }

    const sources = catalog.map(post => {
      const items = next.get(key(post))
      if (!items) throw createError({ statusCode: 409, message: '检查期间公开内容发生变化，请重新检查。' })
      return { post, items }
    })
    index = next
    return sources
  }
}
