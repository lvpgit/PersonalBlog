import type { H3Event } from 'h3'

export function publicDocument(event: H3Event, type: string) {
  const config = useRuntimeConfig(event)
  const site = publicSite(config.public, getRequestURL(event).origin)
  setResponseHeaders(event, {
    'Content-Type': type + '; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': site.allowIndex ? 'noindex, follow' : 'noindex, nofollow',
  })
  return { ...site, apiBase: config.apiBase }
}

export function xmlText(text: string) {
  return text.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}
