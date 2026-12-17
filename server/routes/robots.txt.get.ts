export default defineEventHandler(event => {
  const { origin, allowIndex } = publicDocument(event, 'text/plain')
  return allowIndex
    ? `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n'
})
