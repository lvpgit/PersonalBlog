import { expect, test, type Page } from '@playwright/test'
import { checkWidth, signIn } from './studio'

const origin = 'https://blog.example'

async function readXml(page: Page, path: string) {
  const response = await page.request.get(path)
  await expect(response).toBeOK()
  expect(response.headers()['content-type']).toContain(path === '/rss.xml' ? 'application/rss+xml' : 'application/xml')
  expect(response.headers()['cache-control']).toContain('no-store')
  return page.evaluate(text => {
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    if (doc.querySelector('parsererror')) throw new Error('Invalid XML')
    return {
      namespace: doc.documentElement.namespaceURI,
      version: doc.documentElement.getAttribute('version'),
      title: doc.querySelector('channel > title')?.textContent,
      self: doc.getElementsByTagNameNS('http://www.w3.org/2005/Atom', 'link')[0]?.getAttribute('href'),
      items: Array.from(doc.querySelectorAll('item'), item => ({
        title: item.querySelector('title')?.textContent,
        link: item.querySelector('link')?.textContent,
        guid: item.querySelector('guid')?.textContent,
        date: item.querySelector('pubDate')?.textContent,
        summary: item.querySelector('description')?.textContent,
      })),
      pages: Array.from(doc.querySelectorAll('url'), url => ({
        link: url.querySelector('loc')!.textContent!,
        updated: url.querySelector('lastmod')?.textContent,
      })),
    }
  }, await response.text())
}

test('the footer offers a keyboard-accessible RSS address and only public pages advertise it', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (url: string) => { window.name = url } } })
  })
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/')
  const alternate = page.locator('head link[rel=alternate][type="application/rss+xml"]')
  await expect(alternate).toHaveAttribute('href', origin + '/rss.xml')
  const link = page.getByRole('link', { name: 'RSS 订阅' })
  await expect(link).toHaveAttribute('href', '/rss.xml')
  await link.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'RSS 订阅' })
  await expect(dialog).toContainText(origin + '/rss.xml')
  await dialog.getByRole('button', { name: '复制链接' }).click()
  expect(await page.evaluate(() => window.name)).toBe(origin + '/rss.xml')
  await checkWidth(page)
  await page.keyboard.press('Escape')
  await expect(link).toBeFocused()
  await page.goto('/admin/login')
  await expect(alternate).toHaveCount(0)
  await expect(link).toHaveCount(0)
})

test('RSS delivers plain text safely and sitemap uses publication times and canonical URLs', async ({ page, request }) => {
  await signIn(page)
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  const headers = { 'X-CSRF-TOKEN': csrfToken }
  const article = { id: 'rss-sample', title: 'C++ & Map<K, V> · 中文 📝', summary: 'x < y & z > 0 ]]> "示例"', body: '这里是完整正文' }
  const publish = await page.request.put('/api/admin/articles', { headers, data: { article, publish: true } })
  await expect(publish).toBeOK()
  const version = (await publish.json()).changedAt
  const link = origin + '/articles/' + article.id
  try {
    const { site, projects } = await (await request.get('/api/portfolio')).json()
    const articles = await (await request.get('/api/articles')).json()
    const feed = await readXml(page, '/rss.xml')
    expect(feed).toMatchObject({ version: '2.0', title: site.name, self: origin + '/rss.xml' })
    expect(feed.items).toHaveLength(Math.min(20, articles.length))
    const item = feed.items.find(entry => entry.link === link)!
    expect(item).toMatchObject({ title: article.title, guid: link, date: new Date(version).toUTCString() })
    expect(await page.evaluate(html => new DOMParser().parseFromString(html!, 'text/html').body.textContent, item.summary)).toBe(article.summary)
    const map = await readXml(page, '/sitemap.xml')
    expect(map.namespace).toBe('http://www.sitemaps.org/schemas/sitemap/0.9')
    expect(map.pages).toContainEqual({ link, updated: new Date(version).toISOString() })
    const urls = map.pages.map(entry => entry.link)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls.every(url => url.startsWith(origin + '/') && !url.includes('/admin'))).toBeTruthy()
    for (const path of ['/', '/about', '/articles', '/projects', '/archive']) expect(urls).toContain(origin + path)
    for (const post of articles) expect(urls).toContain(origin + '/articles/' + post.id)
    for (const project of projects) expect(urls).toContain(origin + '/projects/' + project.id)
    expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: ' + origin + '/sitemap.xml')
  } finally {
    const remove = await page.request.post('/api/admin/articles/' + article.id + '/actions', { headers, data: { action: 'DELETE', version } })
    expect(remove.status()).toBe(204)
  }
  for (const path of ['/rss.xml', '/sitemap.xml']) expect(await (await request.get(path)).text()).not.toContain(link)
})
