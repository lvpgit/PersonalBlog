interface Subscription {
  site: { name: string, headline: string, description: string }
  items: { id: string, title: string, summary: string, date: string, publishedAt: number | null }[]
}

export default defineEventHandler(async event => {
  const { apiBase, origin, rssUrl } = publicDocument(event, 'application/rss+xml')
  const { site, items } = await $fetch<Subscription>(apiBase + '/api/feed/rss')
  const entries = items.map(item => {
    const link = xmlText(origin + '/articles/' + item.id)
    const published = new Date(item.publishedAt ?? item.date + 'T00:00:00+08:00')
    // 阅读器会将条目摘要按 HTML 显示，先保留纯文本语义，再写入 XML。
    const summary = item.summary.trim()
    return `    <item>
      <title>${xmlText(item.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${published.toUTCString()}</pubDate>${summary ? `
      <description><![CDATA[${xmlText(summary)}]]></description>` : ''}
    </item>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xmlText(site.name)}</title>
    <link>${xmlText(origin)}/</link>
    <description>${xmlText(site.description || site.headline)}</description>
    <language>zh-CN</language>
    <atom:link rel="self" type="application/rss+xml" href="${xmlText(rssUrl)}"/>
${entries.join('\n')}
  </channel>
</rss>`
})
