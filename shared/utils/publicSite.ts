export function publicSite(config: { siteUrl: string, indexable: boolean }, requestOrigin: string) {
  const { siteUrl, indexable } = config
  const base = URL.canParse(siteUrl) && /^https?:\/\//.test(siteUrl) ? new URL(siteUrl).origin : ''
  const origin = base || requestOrigin
  return {
    origin,
    rssUrl: origin + '/rss.xml',
    allowIndex: !import.meta.dev && !!base && indexable === true,
  }
}
