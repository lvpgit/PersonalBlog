import { expect, test, type Page } from '@playwright/test'
import { checkWidth, removeTestArticle, signIn } from './studio'

const list = '/api/admin/articles'
const schedule = list + '/schedule'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function login(page: Page) {
  await signIn(page)
  return { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
}

test.use({ timezoneId: 'America/New_York' })

test('a new schedule uses Beijing time, can be moved, and is cancelled on autosave', async ({ page, request }) => {
  const headers = await login(page)
  await page.goto('/admin/write/new')
  await button(page, '定时发布').click()
  const dialog = page.getByRole('dialog', { name: '定时发布' })
  const confirm = dialog.getByRole('button', { name: '确认定时' })
  await expect(confirm).toBeDisabled()
  await dialog.getByRole('button', { name: '填写标题' }).click()
  await expect(page.getByLabel('文章标题')).toBeFocused()
  const title = '定时发布与写作台时间'
  await page.getByLabel('文章标题').fill(title)
  await page.getByLabel('正文').fill('公开前保留这段草稿')
  await button(page, '定时发布').click()
  const when = dialog.getByLabel(/发布时间/)
  await when.fill('2020-01-01T09:00')
  await confirm.click()
  await expect(dialog.getByRole('alert')).toHaveText('请选择未来的发布时间。')
  const year = new Date().getUTCFullYear() + 2
  await when.fill(year + '-01-01T00:05')
  await confirm.click()
  await expect(page.locator('.schedule-note')).toContainText(year + '.01.01 00:05')
  await expect(page).toHaveURL(/\/admin\/write\/[a-f0-9-]{36}$/)
  const id = page.url().split('/').pop()!
  const path = list + '/' + id
  const saved = await (await page.request.get(path)).json()
  expect(saved.draft.scheduledAt).toBe(Date.UTC(year - 1, 11, 31, 16, 5))
  expect((await request.get('/api/articles/' + id)).status()).toBe(404)
  await button(page, '保存草稿').click()
  await expect(page.getByText('草稿已保存', { exact: true })).toBeVisible()
  await button(page, '修改时间').click()
  await expect(when).toHaveValue(year + '-01-01T00:05')
  await when.fill(year + '-01-02T19:20')
  await dialog.getByRole('button', { name: '确认改期' }).click()
  await expect(page.locator('.schedule-note')).toContainText('01.02 19:20')
  await page.reload()
  await expect(page.locator('.schedule-note')).toContainText('01.02 19:20')
  await page.getByLabel('正文').fill('这行还没有写完')
  await expect(page.locator('.schedule-note')).toContainText('定时发布已取消', { timeout: 10_000 })
  const draft = await (await page.request.get(path)).json()
  expect(draft.draft.scheduledAt).toBeUndefined()
  expect(draft.draft.body).toBe('这行还没有写完')
  await button(page, '重新定时').click()
  await dialog.getByRole('button', { name: '明早九点' }).click()
  await expect(when).toHaveValue(/T09:00$/)
  await confirm.click()
  await button(page, '取消定时').click()
  await page.getByRole('dialog').getByRole('button', { name: '取消定时' }).click()
  await expect(page.getByText('已取消定时，草稿已保留')).toBeVisible()
  await expect(page.getByLabel('正文')).toHaveValue('这行还没有写完')
  await removeTestArticle(page, id, headers, (await (await page.request.get(path)).json()).changedAt)
})

test('manual edits cancel the plan and publishing early requires confirmation', async ({ page, request }) => {
  const headers = await login(page)
  const article = { id: 'publish-early', title: '确认提前发布', body: '手动改动测试' }
  await expect(await page.request.put(schedule, { headers, data: { article, scheduledAt: Date.now() + 3_600_000 } })).toBeOK()
  await page.goto('/admin/write/' + article.id)
  await page.getByRole('button', { name: '文章设置', exact: true }).click()
  await page.getByLabel('摘要').fill('改过的摘要')
  await button(page, '保存草稿').click()
  await expect(page.locator('.schedule-note')).toContainText('定时发布已取消')
  await button(page, '重新定时').click()
  await button(page, '确认定时').click()
  await button(page, '立即发布').click()
  const dialog = page.getByRole('dialog', { name: '发布检查' })
  await expect(dialog).toContainText('现在发布会取消原来的定时安排')
  const url = '/articles/' + article.id
  expect((await request.get('/api' + url)).status()).toBe(404)
  await dialog.getByRole('button', { name: '立即发布' }).click()
  await page.waitForURL(url)
  const live = await (await request.get('/api' + url)).json()
  expect(live.summary).toBe('改过的摘要')
  expect(live.scheduledAt).toBeUndefined()
  const result = await (await page.request.get(list + '/' + article.id)).json()
  expect(result.draft).toBeFalsy()
  await removeTestArticle(page, article.id, headers, result.changedAt)
})

test('mobile scheduled list supports filtering, cancellation and stale version protection', async ({ page, request }) => {
  const headers = await login(page)
  const article = { id: 'plan-mobile', title: '移动端定时取消', body: '保留正文', tags: ['预约分类'] }
  const data = { article, scheduledAt: Date.now() + 3_600_000 }
  expect((await page.request.put(schedule, { data })).status()).toBe(403)
  expect((await page.request.put(schedule, { headers, data: { ...data, scheduledAt: 1 } })).status()).toBe(400)
  const { changedAt } = await (await page.request.put(schedule, { headers, data })).json()
  const path = list + '/' + article.id
  expect((await request.get(list + '?status=scheduled')).status()).toBe(401)
  expect((await request.get('/articles/' + article.id)).status()).toBe(404)
  for (const feed of ['/rss.xml', '/sitemap.xml']) expect(await (await request.get(feed)).text()).not.toContain(article.id)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.reload()
  await page.getByRole('button', { name: /^已定时/ }).click()
  await page.getByRole('button', { name: '筛选文章' }).click()
  await page.getByLabel('按标签筛选').selectOption('预约分类')
  const row = page.locator('.managed-post').filter({ hasText: article.title })
  await expect(row.locator('.planned')).toContainText('定时发布')
  await checkWidth(page)
  await row.getByRole('link', { name: '编辑' }).click()
  await button(page, '修改时间').click()
  await expect(page.getByRole('dialog')).toContainText('北京时间')
  await checkWidth(page)
  await button(page, '返回编辑').click()
  await page.getByRole('link', { name: '返回文章管理' }).click()
  await row.getByRole('button', { name: /更多操作/ }).click()
  await row.getByRole('button', { name: '取消定时' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '取消定时' }).click()
  await expect(row).toHaveCount(0)
  const stale = await page.request.put(schedule, { headers, data: { ...data, version: changedAt } })
  expect(stale.status()).toBe(409)
  const cancelled = await (await page.request.get(path)).json()
  expect(cancelled.draft.scheduledAt).toBeUndefined()
  await removeTestArticle(page, article.id, headers, cancelled.changedAt)
})

test('the server publishes an update unattended and the list refreshes after the deadline', async ({ page, request }) => {
  const headers = await login(page)
  const id = 'schedule-reader'
  const article = { id, title: '定时更新原版', body: '旧内容' }
  const saved = await page.request.put(list, { headers, data: { article, publish: true } })
  const version = (await saved.json()).changedAt
  const title = '定时更新修订稿'
  const url = '/articles/' + id
  const scheduledAt = Date.now() + 5000
  const scheduled = await page.request.put(schedule, { headers, data: {
    article: { ...article, title, body: '到期后更新' }, version, scheduledAt,
  } })
  await expect(scheduled).toBeOK()
  expect((await (await request.get('/api' + url)).json()).title).toBe(article.title)
  await page.reload()
  await page.getByRole('button', { name: /^已定时/ }).click()
  await expect(page.locator('.planned')).toBeVisible()
  await expect.poll(async () => (await (await request.get('/api' + url)).json()).title, { timeout: 22_000 }).toBe(title)
  expect(Date.now()).toBeGreaterThanOrEqual(scheduledAt)
  await expect(page.locator('.planned')).toHaveCount(0, { timeout: 13_000 })
  await expect(page.getByText('这里还没有已定时文章。')).toBeVisible()
  const result = await (await page.request.get(list + '/' + id)).json()
  expect(result.draft).toBeFalsy()
  expect(result.published.scheduledAt).toBeUndefined()
  expect(await (await page.request.get(list + '/' + id + '/versions')).json()).toHaveLength(2)
  expect(await (await request.get('/rss.xml')).text()).toContain(title)
  await removeTestArticle(page, id, headers, result.changedAt)
})
