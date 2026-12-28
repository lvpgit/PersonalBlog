import { articleImages, locateImages, pictureReference } from '~/utils/markdown'
import type { PictureReport } from '~/utils/pictureChecks'

const readSources = publicReferenceIndex((body, origin, site) => {
  const images = articleImages(body)
  if (images.length) locateImages(body, images)
  return images.map(image => pictureReference(image, origin, site))
})

export default defineEventHandler(async (event): Promise<PictureReport> => {
  const records = await readSources(event)
  const external = getQuery(event).external === '1'
  const sources = records.filter(source => source.items.length).map(({ post, items }) => ({
    id: post.id, title: post.title, version: post.changedAt,
    images: items.map(item => item.kind === 'external' && !external ? { ...item, url: undefined } : item),
  }))
  return { total: records.length, sources }
})
