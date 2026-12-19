import { expect, test } from '@playwright/test'
import { checkWidth } from './studio'

const article = '/articles/build-a-search-engine'
const project = '/projects/needle'
const origin = 'https://blog.example'

test.describe('server-rendered sharing metadata', () => {
  test.use({ javaScriptEnabled: false })

  test('public cards use the configured origin and clean paths without client scripts', async ({ page, request }) => {
    const post = await (await request.get('/api' + article)).json()
    await page.goto(article + '?from=sample#section-1')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + article)
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'index, follow')
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', post.summary)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', post.title)
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', post.summary)
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', origin + article)
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article')
    await expect(page.locator('meta[property="article:published_time"]')).toHaveAttribute('content', post.date)
    const cover = (await page.locator('meta[property="og:image"]').getAttribute('content'))!
    expect(new URL(cover).origin).toBe(origin)
    expect((await request.get(new URL(cover).pathname)).headers()['content-type']).toMatch(/^image\//)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', cover)

    for (const path of ['/', '/about', '/articles', '/archive', '/projects', project]) {
      await page.goto(path)
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + path)
      await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website')
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'index, follow')
    }
  })

  test('no share metadata or indexing for private and missing pages, no search terms in cards', async ({ page }) => {
    for (const path of ['/admin', '/admin/login', '/admin/preview', '/articles/missing', '/projects/missing', '/missing']) {
      const response = await page.goto(path)
      expect(response?.status()).toBe(path.startsWith('/admin') ? 200 : 404)
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow')
      await expect(page.locator('meta[property^="og:"], meta[name^="twitter:"], link[rel=canonical], .share-actions')).toHaveCount(0)
    }
    await page.goto('/articles?q=personal-query')
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow')
    await expect(page.locator('head [content*="personal-query"], head [href*="personal-query"]')).toHaveCount(0)
  })
})

test('public pages request only their own illustrations and use compressed styles', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const images: string[] = []
  page.on('request', req => {
    if (/\/(landscape|writing-desk).*\.webp$/.test(req.url())) images.push(req.url())
  })
  for (const path of [article, project]) {
    await page.goto(path, { waitUntil: 'networkidle' })
  }
  expect(images).toEqual([])

  await page.goto('/', { waitUntil: 'networkidle' })
  const src = await page.locator('.opening .illustration').evaluate((img: HTMLImageElement) => img.currentSrc)
  await expect(page.locator('link[rel=preload][as=image]')).toHaveAttribute('imagesrcset', /landscape-small/)
  expect(src).toContain('landscape-small')
  expect(images).toEqual([src])

  const css = await page.locator('link[rel=stylesheet]').first().getAttribute('href')
  for (const encoding of ['br', 'gzip']) {
    const style = await request.get(css!, { headers: { 'Accept-Encoding': encoding } })
    expect(style.headers()['content-encoding']).toBe(encoding)
    expect(style.headers()['cache-control']).toContain('immutable')
  }
})

test('copy and native share follow client navigation and ignore campaign and chapter parameters', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (url: string) => { window.name = url } } })
    Object.defineProperty(navigator, 'share', { value: (data: ShareData) => { window.name = JSON.stringify(data) } })
  })
  await page.goto(article + '?source=local#section-1')
  await expect(page.locator('.search-button')).toBeEnabled()
  const copy = page.getByRole('button', { name: '复制链接' })
  await copy.press('Enter')
  await expect(copy).toHaveText('复制成功')
  expect(await page.evaluate(() => window.name)).toBe(origin + article)
  await page.locator('.article-heading .meta a').click()
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', origin + project)
  await expect(page.locator('meta[property="article:published_time"]')).toHaveCount(0)
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website')
  await page.getByRole('button', { name: '分享', exact: true }).click()
  expect(JSON.parse(await page.evaluate(() => window.name))).toEqual({ title: 'Needle', url: origin + project })
  await copy.click()
  expect(await page.evaluate(() => window.name)).toBe(origin + project)
})

test('phone sharing handles cancellation and unavailable clipboard without losing the page', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
    Object.defineProperty(navigator, 'share', { value: () => Promise.reject(new DOMException('', 'AbortError')) })
  })
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto(article)
  await page.getByRole('button', { name: '分享', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const copy = page.getByRole('button', { name: '复制链接' })
  await copy.click()
  const input = page.getByRole('textbox', { name: '页面链接' })
  await expect(input).toBeFocused()
  await expect(input).toHaveValue(origin + article)
  expect(await input.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, (origin + article).length])
  await checkWidth(page)
  await page.keyboard.press('Escape')
  await expect(copy).toBeFocused()
  await checkWidth(page)
})
