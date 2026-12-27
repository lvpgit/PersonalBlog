import { expect, test } from '@playwright/test'
import { enter, signIn } from './studio'

test('dynamic pages, missing items and session responses are not stored', async ({ request }) => {
  for (const [path, status] of [
    ['/', 200], ['/articles/build-a-search-engine', 200], ['/articles/missing', 404],
    ['/projects/needle', 200], ['/missing', 404], ['/admin', 200], ['/admin/login', 200],
    ['/api/feed', 200], ['/api/feed/tags', 200], ['/api/session', 200], ['/api/admin/articles', 401],
  ] as const) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(status)
    expect(response.headers()['cache-control'], path).toContain('no-store')
  }
})

test('the public proxy forwards generated request IDs and keeps monitoring private', async ({ request }) => {
  const response = await request.get('/api/feed', { headers: { 'X-Request-Id': 'from-client' } })
  expect(response.status()).toBe(200)
  const id = response.headers()['x-request-id']
  expect(id).toMatch(/^[0-9a-f-]{36}$/)
  expect((await request.post('/api/login')).status()).toBe(401)
  const denied = await request.get('/api/admin/account')
  expect(denied.status()).toBe(401)
  expect(denied.headers()['x-request-id']).toBeTruthy()
  expect(denied.headers()['x-request-id']).not.toBe(id)
  for (const path of ['/actuator/health', '/actuator/metrics', '/api/actuator/health']) {
    expect([401, 404]).toContain((await request.get(path)).status())
  }
})

test('a returning reader sees the current publication without reloading or counting another view', async ({ page, browser, baseURL }) => {
  await signIn(page)
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  const headers = { 'X-CSRF-TOKEN': csrfToken }
  const article = { id: 'cache-post', title: '缓存旧标题', body: '缓存旧正文' }
  const path = '/articles/' + article.id
  const guest = await browser.newPage({ baseURL })
  const views: string[] = []
  guest.on('request', req => { if (req.url().endsWith('/api/views')) views.push(req.url()) })
  let version: number
  async function publish(title: string, body: string) {
    const data = { article: { ...article, title, body }, publish: true, version }
    const result = await page.request.put('/api/admin/articles', { headers, data })
    await expect(result).toBeOK()
    version = (await result.json()).changedAt
  }
  async function action(action: 'WITHDRAW' | 'DELETE') {
    const url = '/api/admin/articles/' + article.id
    const { changedAt } = await (await page.request.get(url)).json()
    const result = await page.request.post(url + '/actions', { headers, data: { action, version: changedAt } })
    expect(result.status()).toBe(204)
  }
  try {
    await publish(article.title, article.body)
    await guest.goto(path)
    await expect(guest.locator('.search-button')).toBeEnabled()
    await expect(guest.locator('article h1')).toHaveText(article.title)
    await publish('缓存新标题', '缓存新正文')
    await guest.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(guest.locator('article h1')).toHaveText('缓存新标题')
    await expect(guest.locator('.prose')).toContainText('缓存新正文')
    await expect(guest.locator('meta[property="og:title"]')).toHaveAttribute('content', '缓存新标题')
    await guest.getByRole('button', { name: '搜索文章和项目' }).click()
    const search = guest.getByRole('dialog', { name: '全站搜索' })
    await search.getByRole('combobox').fill('缓存新标题')
    await expect(search).toContainText('缓存新标题')
    await action('WITHDRAW')
    await guest.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await expect(search).toContainText('没有匹配的内容')
    await guest.keyboard.press('Escape')
    await expect(guest.getByRole('heading', { name: '找不到这一页' })).toBeVisible()
    await expect(guest.locator('article, meta[property="og:title"], link[rel=canonical]')).toHaveCount(0)
    expect((await guest.request.get(path)).status()).toBe(404)
    expect(views).toHaveLength(1)
  } finally {
    await guest.close()
    await action('DELETE')
  }
})

test('logout clears saved data across tabs but pauses unsaved input until the author signs in', async ({ page }) => {
  await signIn(page)
  const saved = await page.context().newPage()
  await saved.goto('/admin/write/build-a-search-engine')
  await expect(saved.getByLabel('正文', { exact: true })).toBeVisible()
  const draft = await page.context().newPage()
  await draft.goto('/admin/write/new')
  const body = draft.getByLabel('正文', { exact: true })
  const settings = draft.getByRole('button', { name: '文章设置', exact: true })
  await settings.click()
  await draft.locator('#project').selectOption('needle')
  await settings.click()
  await body.fill('暂时保留在编辑器中')
  await draft.getByRole('button', { name: '访客预览' }).click()
  await expect(draft.frameLocator('iframe[title="访客页面"]').locator('.prose')).toContainText('暂时保留在编辑器中')
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page).toHaveURL(/\/admin\/login$/)
  await expect(saved).toHaveURL(/\/admin\/login\?next=/)
  await expect(saved.locator('textarea')).toHaveCount(0)
  await expect(draft.getByRole('heading', { name: '请重新登录' })).toBeVisible()
  await expect(body).toHaveCount(0)
  await expect(draft.locator('iframe')).toHaveCount(0)
  expect((await draft.request.get('/api/admin/articles')).status()).toBe(401)
  await enter(page)
  await expect(body).toHaveValue('暂时保留在编辑器中')
  await expect(draft.locator('iframe')).toHaveCount(0)
  await settings.click()
  await expect(draft.locator('#project')).toHaveValue('needle')
  await draft.locator('#project').selectOption('')
  await body.clear()
  await draft.close()
  await saved.close()
})

test('a late session check and browser Back cannot reopen the studio after logout', async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: '设置', exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/settings$/)
  const reader = await page.context().newPage()
  await reader.goto('/')
  const shortcut = reader.locator('.bottom a[href="/admin"]')
  await expect(shortcut).toBeVisible()
  const waiting = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  await reader.route('**/api/session', async route => {
    const response = await route.fetch()
    waiting.resolve()
    await release.promise
    await route.fulfill({ response })
  }, { times: 1 })
  await reader.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await waiting.promise
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(shortcut).toHaveCount(0)
  const checked = reader.waitForResponse('**/api/session')
  release.resolve()
  await checked
  await reader.waitForLoadState('networkidle')
  await expect(shortcut).toHaveCount(0)
  await page.goBack()
  await expect(page.getByRole('heading', { name: '登录写作台' })).toBeVisible()
  await expect(page.locator('.studio nav')).toHaveCount(0)
  await reader.close()
})
