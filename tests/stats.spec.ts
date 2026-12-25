import { expect, test, type Page } from '@playwright/test'
import { checkWidth, enter, signIn } from './studio'

const report = async (author: Page) => (await author.request.get('/api/admin/stats')).json()

test('each visible public page reports a single clean path without search, referrer or visitor session', async ({ page }) => {
  const paths: string[] = []
  page.on('request', request => {
    if (!request.url().endsWith('/api/views')) return
    expect(request.headers().referer).toBeFalsy()
    const body = request.postDataJSON()
    if (!paths.length) expect(body.visitor).toMatch(/^[0-9a-f]{32}$/)
    expect(Object.keys(body)).toEqual(paths.length ? ['path'] : ['path', 'visitor'])
    paths.push(request.postDataJSON().path)
  })
  await page.goto('/?source=private')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('personal-blog:visitor'))).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  await page.goto('/articles/build-a-search-engine?source=private')
  await page.locator('.contents a').nth(1).click()
  await expect(page).toHaveURL(/#section-2$/)
  await page.getByRole('link', { name: /全部开发记录/ }).click()
  await expect.poll(() => paths.length).toBe(3)
  await page.goto('/articles?q=private')
  await expect.poll(() => paths.length).toBe(4)
  await page.locator('#main-nav a[href="/archive"]').click()
  await page.getByRole('link', { name: /2025 年/ }).click()
  await expect(page).toHaveURL(/year=2025$/)
  await page.goto('/articles/not-a-published-post')
  await expect(page.locator('.search-button')).toBeEnabled()
  await page.goto('/admin/login')
  expect(paths).toEqual(['/', '/articles/build-a-search-engine', '/projects/needle', '/articles', '/archive'])
  expect(await page.context().cookies()).not.toContainEqual(expect.objectContaining({ name: 'PERSONAL_BLOG_SESSION' }))
})

test('visitor IDs are shared across tabs, rotate at Beijing midnight and degrade to PV without storage', async ({ page, context }) => {
  // 暂不确认首次上报，检查并行和重试时复用编号，跨日后重新生成。
  await context.route('**/api/views', route => route.fulfill({ status: 204 }))
  const second = await context.newPage()
  const load = async (tab: Page, path: string) => {
    const req = tab.waitForRequest(request => request.url().endsWith('/api/views'))
    await tab.goto(path)
    return (await req).postDataJSON()
  }
  await context.clock.setFixedTime(new Date('2026-01-31T15:59:55Z'))
  const [a, b] = await Promise.all([load(page, '/'), load(second, '/about')])
  expect(a.visitor).toMatch(/^[a-f0-9]{32}$/)
  expect(b.visitor).toBe(a.visitor)
  await second.close()
  await context.clock.setFixedTime(new Date('2026-01-31T16:00:00Z'))
  const next = await load(page, '/archive')
  expect(next.visitor).toMatch(/^[a-f0-9]{32}$/)
  expect(next.visitor).not.toBe(a.visitor)
  await page.addInitScript(() => {
    const getItem = Storage.prototype.getItem
    Storage.prototype.getItem = function (key) {
      if (key === 'personal-blog:visitor') throw new DOMException('Blocked', 'SecurityError')
      return getItem.call(this, key)
    }
  })
  expect(await load(page, '/about')).toEqual({ path: '/about' })
})

test('only the author reads statistics and only valid anonymous views increment them', async ({ page, request }) => {
  expect((await request.get('/api/admin/stats')).status()).toBe(401)
  await signIn(page)
  const before = await report(page)
  const visitor = 'f'.repeat(32)
  expect((await request.post('/api/views', { data: { path: '/', visitor: 'invalid' } })).status()).toBe(400)
  expect((await page.request.get('/api/admin/stats?days=8')).status()).toBe(400)
  for (const path of ['/admin', '/articles?q=private', '/projects/test/other', '/api/session', 'resume']) {
    expect((await request.post('/api/views', { data: { path } })).status()).toBe(400)
  }
  expect((await request.post('/api/views', { form: { path: '/' } })).status()).toBe(415)
  for (const path of ['/articles/invalid-page', '/projects/absent']) {
    const invalid = await request.post('/api/views', { data: { path, visitor } })
    expect(invalid.status()).toBe(204)
    expect(invalid.headers()['x-visitor-day']).toBeUndefined()
  }
  await page.goto('/about')
  const ignored = await page.request.post('/api/views', { data: { path: '/', visitor } })
  expect(ignored.status()).toBe(204)
  expect(ignored.headers()['x-visitor-day']).toBeUndefined()
  expect(await report(page)).toEqual(before)
  const hits = await Promise.all(Array.from({ length: 16 }, () => request.post('/api/views', { data: { path: '/about', visitor } })))
  expect(hits.every(hit => hit.status() === 204 && !hit.headers()['set-cookie'])).toBeTruthy()
  const after = await report(page)
  expect(hits.every(hit => hit.headers()['x-visitor-day'] === after.days.at(-1).date)).toBeTruthy()
  expect(after.total).toBe(before.total + 16)
  expect(after.days.at(-1).visitors).toBe(before.days.at(-1).visitors + 1)
  await request.post('/api/views', { data: { path: '/', visitor } })
  await request.post('/api/views', { data: { path: '/', visitor: 'e'.repeat(32) } })
  const result = await report(page)
  expect(result.days.at(-1).visitors).toBe(before.days.at(-1).visitors + 2)
  expect(result.total).toBe(before.total + 18)
  expect(after.days.at(-1).about).toBe(before.days.at(-1).about + 16)
})

test('dashboard supports login return, periods, chart keyboard, refresh and cross-tab logout', async ({ page, request }) => {
  await page.goto('/admin/stats')
  await expect(page).toHaveURL(/\/admin\/login\?next=/)
  await enter(page)
  await expect(page).toHaveURL('/admin/stats')
  const heading = page.getByRole('heading', { name: '数据概览' })
  await expect(heading).toBeVisible()
  await expect(page.locator('.metrics dd')).toHaveCount(4)
  await request.post('/api/views', { data: { path: '/projects/needle', visitor: 'b'.repeat(32) } })
  await request.post('/api/views', { data: { path: '/articles/build-a-search-engine' } })
  const actual = await report(page)
  await page.getByRole('button', { name: '刷新', exact: true }).click()
  await expect(page.locator('.metrics dd').last()).toHaveText(actual.total.toLocaleString())
  const uv = actual.days.at(-1).visitors.toLocaleString()
  await expect(page.locator('.profile .uv dd')).toHaveText(uv)
  await expect(page.locator('.legend .uv')).toContainText('日均 ' + uv)
  for (const key of ['articles', 'projects']) {
    await expect(page.locator(`.rankings a[href^="/${key}/"]`).first()).toHaveAttribute('href', `/${key}/${actual[key][0].id}`)
  }
  const metrics = await page.locator('.metrics dd').allTextContents()
  const chart = page.getByRole('slider', { name: '按日期查看浏览量' })
  await expect(chart).toHaveAttribute('max', '6')
  await expect(chart).toHaveAttribute('aria-valuetext', new RegExp('访客 ' + uv + '$'))
  await chart.press('Home')
  await expect(chart).toHaveAttribute('aria-valuetext', /访客 —$/)
  await expect(chart).toHaveValue('0')
  await chart.press('ArrowRight')
  await expect(chart).toHaveValue('1')
  await page.getByRole('button', { name: '近 30 天' }).click()
  await expect(chart).toHaveAttribute('max', '29')
  await expect(page.locator('.metrics dd')).toHaveText(metrics)
  await expect(page.locator('.legend small')).toContainText('已采集 1 天')
  await expect(chart).toHaveAttribute('aria-valuetext', new RegExp('访客 ' + uv + '$'))
  await page.getByRole('button', { name: '统计说明' }).click()
  await expect(page.getByRole('dialog')).toContainText('北京时间')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 320, height: 680 })
  await checkWidth(page)
  const other = await page.context().newPage()
  await other.goto('/admin')
  await other.getByRole('button', { name: '退出登录' }).click()
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(heading).toHaveCount(0)
  await other.close()
})

test('article totals stay in the studio and are not copied to the public article', async ({ page, request }) => {
  const id = 'build-a-search-engine'
  await request.post('/api/views', { data: { path: '/articles/' + id } })
  await signIn(page)
  const data = await (await page.request.get('/api/admin/articles?q=' + id)).json()
  const views = data.items[0].published.views
  expect(views).toBeGreaterThan(0)
  const item = page.locator('.managed-post').filter({ has: page.locator('h2 a[href="/admin/write/' + id + '"]') })
  await expect(item.locator('.views')).toHaveText(views.toLocaleString() + ' 次浏览')
  expect(await (await request.get('/api/articles/' + id)).json()).not.toHaveProperty('views')
  expect((await (await request.get('/api/feed')).json()).items.every((post: object) => !('views' in post))).toBe(true)
})
