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
    const images = page.locator('meta[property^="og:image"], meta[name^="twitter:image"]')
    await expect(images).toHaveCount(0)
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary')

    for (const path of ['/', '/about', '/articles', '/archive', '/projects', project]) {
      await page.goto(path)
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + path)
      await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website')
      await expect(images).toHaveCount(0)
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

test('default pages and the theme picker need no decorative assets and still use compressed styles', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const images: string[] = []
  page.on('request', req => {
    if (/\/(landscape|writing-desk|ribbon).*\.(webp|png)$/.test(req.url())) images.push(req.url())
  })
  for (const path of [article, project, '/about', '/projects', '/admin/login', '/']) {
    await page.goto(path)
    await expect(page.locator('link[rel=preload][as=image]')).toHaveCount(0)
  }
  await page.locator('.theme-toggle').click()
  await expect(page.locator('.theme-choice').first()).toBeVisible()
  expect(images).toEqual([])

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

test('section links keep the current position on copy and open below the mobile toolbar', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (url: string) => { window.name = url } } })
  })
  await page.goto(article + '?source=sample#section-2')
  const heading = page.locator('#section-2')
  await expect(heading).toBeInViewport()
  const copy = heading.getByRole('button', { name: '复制小节链接' })
  await expect(copy).toHaveId('heading-把写入过程实现出来')
  const top = await page.evaluate(() => scrollY)
  await copy.click()
  await expect(page.getByRole('status').filter({ hasText: '已复制小节链接' })).toBeVisible()
  const url = await page.evaluate(() => window.name)
  expect(url).toBe(origin + article + '#heading-' + encodeURIComponent('把写入过程实现出来'))
  expect(await page.evaluate(() => scrollY)).toBe(top)
  await expect(page).toHaveURL(/\?source=sample#section-2$/)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto(url.slice(origin.length))
  await expect(page.locator('.search-button')).toBeEnabled()
  await expect(heading).toBeInViewport()
  await expect(page.locator('.toc-toggle')).toHaveText('把写入过程实现出来')
  const guide = (await page.locator('.reader-guide').boundingBox())!
  expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(guide.y + guide.height)
  await checkWidth(page)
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
  await page.getByRole('button', { name: '专注阅读' }).click()
  const section = page.locator('#section-2 .section-copy')
  await section.click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue(origin + article + '#heading-' + encodeURIComponent('把写入过程实现出来'))
  await page.keyboard.press('Escape')
  await expect(section).toBeFocused()
  await expect(page.getByRole('button', { name: '退出专注阅读' })).toBeVisible()
  await checkWidth(page)
})
