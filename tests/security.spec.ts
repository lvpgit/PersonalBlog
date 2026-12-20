import { randomUUID } from 'node:crypto'
import { test, expect } from '@playwright/test'
import { checkWidth, enter, signIn } from './studio'

test('the login page respects Retry-After and becomes available again', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await page.goto('/admin/login')
  await page.clock.install()
  await page.getByLabel('账号').fill('missing-' + randomUUID())
  await page.getByLabel('密码').fill('invalid-test-input')
  const login = page.getByRole('button', { name: '登录', exact: true })
  for (let i = 0; i < 5; i++) {
    await login.click()
    await expect(page.getByRole('alert')).toHaveText('账号或密码不正确。')
  }
  const blocked = page.waitForResponse('**/api/login')
  await login.click()
  const response = await blocked
  expect(response.status()).toBe(429)
  const seconds = Number(response.headers()['retry-after'])
  expect(seconds).toBeGreaterThan(0)
  expect(seconds).toBeLessThanOrEqual(60)
  await expect(page.getByRole('alert')).toContainText('过于频繁')
  await expect(page.getByRole('button', { name: /秒后重试/ })).toBeDisabled()
  await checkWidth(page)
  await page.clock.fastForward(seconds * 1000 + 1000)
  await expect(login).toBeEnabled()
  await enter(page)
  await expect(page.getByRole('heading', { name: '文章管理' })).toBeVisible()
})

test('author sessions rotate at login, require CSRF on writes and end at logout', async ({ page, context, request }) => {
  const cookie = async () => (await context.cookies()).find(c => c.name === 'PERSONAL_BLOG_SESSION')
  const guest = await (await request.get('/api/session')).json()
  for (const route of ['account', 'portfolio', 'articles', 'images', 'stats']) {
    expect((await request.get('/api/admin/' + route)).status(), route).toBe(401)
  }
  const headers = { 'X-CSRF-TOKEN': guest.csrfToken }
  const multipart = { file: { name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) } }
  for (const route of ['images', 'resumes']) {
    expect((await request.post('/api/admin/' + route, { headers, multipart })).status(), route).toBe(401)
  }

  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/login$/)
  const anonymous = await cookie()
  expect(anonymous?.httpOnly).toBe(true)
  expect(anonymous?.sameSite).toBe('Lax')
  await enter(page)
  await expect(page.getByRole('heading', { name: '文章管理' })).toBeVisible()
  const author = await cookie()
  expect(!!author && author.value !== anonymous?.value).toBe(true)
  expect((await page.request.post('/api/admin/images', { multipart })).status()).toBe(403)
  expect((await page.request.post('/api/logout')).status()).toBe(403)
  await expect(await page.request.get('/api/admin/account')).toBeOK()
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page).toHaveURL(/\/admin\/login$/)
  expect(!!(await cookie())).toBe(false)
  expect((await page.request.get('/api/admin/account')).status()).toBe(401)
})

test('media upload enforces format, file size and total request size through the proxy', async ({ page }) => {
  await signIn(page)
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  const headers = { 'X-CSRF-TOKEN': csrfToken }
  const list = async () => (await page.request.get('/api/admin/images')).json()
  const original = await list()
  function upload(type: 'images' | 'resumes', buffer: Buffer) {
    const name = type === 'images' ? 'photo.png' : 'file.pdf'
    const mimeType = type === 'images' ? 'image/png' : 'application/pdf'
    return page.request.post('/api/admin/' + type, { headers, multipart: { file: { name, mimeType, buffer } } })
  }
  expect((await upload('images', Buffer.from('plain text'))).status()).toBe(400)
  expect((await upload('resumes', Buffer.from('%PDF-1.7'))).status()).toBe(400)
  const mb = 1024 * 1024
  expect((await upload('images', Buffer.alloc(5 * mb))).status()).toBe(400)
  expect((await upload('images', Buffer.alloc(5 * mb + 1))).status()).toBe(413)
  expect((await upload('resumes', Buffer.alloc(6 * mb + 1))).status()).toBe(413)
  expect(await list()).toEqual(original)
})
