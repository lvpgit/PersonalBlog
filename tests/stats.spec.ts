import { expect, test, type Page } from '@playwright/test'
import { checkWidth, enter, signIn } from './studio'

const report = async (author: Page) => (await author.request.get('/api/admin/stats')).json()

test('each visible public page reports a single clean path without search, referrer or visitor session', async ({ page }) => {
  const paths: string[] = []
  page.on('request', request => {
    if (!request.url().endsWith('/api/views')) return
    expect(request.headers().referer).toBeFalsy()
    expect(Object.keys(request.postDataJSON())).toEqual(['path'])
    paths.push(request.postDataJSON().path)
  })
  await page.goto('/?source=private')
  await expect.poll(() => paths.length).toBe(1)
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

test('only the author reads statistics and only valid anonymous views increment them', async ({ page, request }) => {
  expect((await request.get('/api/admin/stats')).status()).toBe(401)
  await signIn(page)
  const before = await report(page)
  expect((await page.request.get('/api/admin/stats?days=8')).status()).toBe(400)
  for (const path of ['/admin', '/articles?q=private', '/projects/test/other', '/api/session', 'resume']) {
    expect((await request.post('/api/views', { data: { path } })).status()).toBe(400)
  }
  expect((await request.post('/api/views', { form: { path: '/' } })).status()).toBe(415)
  for (const path of ['/articles/invalid-page', '/projects/absent']) {
    expect((await request.post('/api/views', { data: { path } })).status()).toBe(204)
  }
  await page.goto('/about')
  expect((await page.request.post('/api/views', { data: { path: '/' } })).status()).toBe(204)
  expect((await report(page)).total).toBe(before.total)
  const hits = await Promise.all(Array.from({ length: 16 }, () => request.post('/api/views', { data: { path: '/about' } })))
  expect(hits.every(hit => hit.status() === 204 && !hit.headers()['set-cookie'])).toBeTruthy()
  const after = await report(page)
  expect(after.total).toBe(before.total + 16)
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
  await request.post('/api/views', { data: { path: '/projects/needle' } })
  await request.post('/api/views', { data: { path: '/articles/build-a-search-engine' } })
  const actual = await report(page)
  await page.getByRole('button', { name: '刷新', exact: true }).click()
  await expect(page.locator('.metrics dd').last()).toHaveText(actual.total.toLocaleString())
  for (const key of ['articles', 'projects']) {
    await expect(page.locator(`.rankings a[href^="/${key}/"]`).first()).toHaveAttribute('href', `/${key}/${actual[key][0].id}`)
  }
  const metrics = await page.locator('.metrics dd').allTextContents()
  const chart = page.getByRole('slider', { name: '按日期查看浏览量' })
  await expect(chart).toHaveAttribute('max', '6')
  await chart.press('Home')
  await expect(chart).toHaveValue('0')
  await chart.press('ArrowRight')
  await expect(chart).toHaveValue('1')
  await page.getByRole('button', { name: '近 30 天' }).click()
  await expect(chart).toHaveAttribute('max', '29')
  await expect(page.locator('.metrics dd')).toHaveText(metrics)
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
