interface Sitemap {
  projects: string[]
  series: string[]
  articles: { id: string, year: number, modifiedAt: number | null }[]
  articlePages: number
}

export default defineEventHandler(async event => {
  const { apiBase, origin } = publicDocument(event, 'application/xml')
  const { projects, series, articles, articlePages } = await $fetch<Sitemap>(apiBase + '/api/feed/sitemap')
  const paths = ['/', '/articles', '/projects', '/archive', '/about']
  for (let page = 2; page <= articlePages; page++) paths.push('/articles?page=' + page)
  for (const year of new Set(articles.map(post => post.year))) paths.push('/archive?year=' + year)
  for (const id of projects) paths.push('/projects/' + id)
  if (series.length) paths.push('/series')
  for (const id of series) paths.push('/series/' + id)

  function entry(path: string, modified?: number | null) {
    const date = modified == null ? '' : `<lastmod>${new Date(modified).toISOString()}</lastmod>`
    return `  <url><loc>${xmlText(origin + path)}</loc>${date}</url>`
  }
  const urls = paths.map(path => entry(path))
  for (const post of articles) urls.push(entry('/articles/' + post.id, post.modifiedAt))
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`
})
