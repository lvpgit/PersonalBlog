import { articleParts, internalLinks } from '~/utils/markdown'
import { affectedLinks, referencesTo, type ReferenceReport } from '~/utils/references'

const readSources = publicReferenceIndex((body, origin, site) =>
  internalLinks(articleParts(body).links, origin, site).map(({ path, label, line, occurrence }) => ({ path, label, line, occurrence })))

export default defineEventHandler(async (event): Promise<ReferenceReport> => {
  const records = await readSources(event)
  const sources = records.map(({ post: { id, title, project, seriesId }, items: links }) => ({ id, title, project, seriesId, links }))
  const { target, impact, hide } = getQuery(event)
  const total = sources.length
  if (typeof impact === 'string') return { total, sources: affectedLinks(sources, impact, hide === 'true') }
  if (typeof target === 'string') return { total, sources: referencesTo(sources, new Set([target])) }
  return { total, sources: sources.filter(source => source.links.length) }
})
