import { expect, test } from '@playwright/test'
import type { StudioPage } from '../app/utils/notebook'
import { checkWidth, removeTestArticle, signIn } from './studio'

const list = '/api/admin/articles'

test('trash keeps both versions private until the author explicitly republishes', async ({ page, request }) => {
  const id = 'trash-reader'
  const article = { id, title: '并发写入的公开记录', body: '回收流程的初稿', project: 'needle', tags: ['回收测试'] }
  const title = '待核对的并发写入记录'
  const url = '/articles/' + id
  expect((await request.get(list + '?status=trash')).status()).toBe(401)
  await signIn(page)
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const published = await page.request.put(list, { headers, data: { article, publish: true } })
  const version = (await published.json()).changedAt
  const saved = await page.request.put(list, {
    headers, data: { article: { ...article, title, body: '尚未发布的修订' }, version, publish: false },
  })
  await expect(saved).toBeOK()
  const path = list + '/' + id
  const history = await (await page.request.get(path + '/versions')).json()
  expect(history).toHaveLength(1)
  for (const feed of ['/rss.xml', '/sitemap.xml']) expect(await (await request.get(feed)).text()).toContain(url)
  await page.reload()
  const row = page.locator('.managed-post').filter({ hasText: title })
  await row.getByRole('button', { name: /更多操作/ }).click()
  await row.getByRole('button', { name: '移入回收站' }).click()
  const box = page.getByRole('dialog')
  await expect(box).toContainText('30 天')
  await box.getByRole('button', { name: '移入回收站' }).click()
  await expect(page.getByText('已移入回收站，30 天内可恢复。')).toBeVisible()
  await expect(row).toHaveCount(0)
  for (const feed of ['/rss.xml', '/sitemap.xml']) expect(await (await request.get(feed)).text()).not.toContain(url)
  expect((await request.get(url)).status()).toBe(404)
  expect((await request.get('/api' + url)).status()).toBe(404)
  expect((await page.request.get(path)).status()).toBe(404)
  expect(await (await request.get('/api/articles?q=' + encodeURIComponent(article.title))).json()).toEqual([])

  await page.setViewportSize({ width: 320, height: 740 })
  await page.getByRole('button', { name: /^回收站/ }).click()
  await expect(row).toContainText(article.title)
  await expect(row.getByRole('link', { name: '编辑' })).toHaveCount(0)
  await expect(row.locator('.group')).toBeVisible()
  await expect(row.locator('time')).toContainText('清理')
  await checkWidth(page)
  await page.getByLabel('搜索文章').fill(article.title)
  await expect(page.locator('.columns')).toContainText('共 1 篇')
  await row.getByRole('button', { name: '恢复', exact: true }).click()
  await expect(page.getByText('文章已恢复，仅自己可见。')).toBeVisible()
  expect((await request.get('/api' + url)).status()).toBe(404)
  const restored = await (await page.request.get(path)).json()
  expect(restored.published.withdrawn).toBe(true)
  expect(restored.draft.title).toBe(title)
  expect(await (await page.request.get(path + '/versions')).json()).toEqual(history)
  await page.getByRole('button', { name: /^全部/ }).click()
  await expect(page.getByLabel('搜索文章')).toHaveValue('')
  await row.getByRole('link', { name: '编辑' }).click()
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue('尚未发布的修订')
  await page.getByRole('button', { name: '重新发布' }).click()
  await expect(page.locator('article h1')).toHaveText(title)
  await removeTestArticle(page, id, headers, (await (await page.request.get(path)).json()).changedAt)
})

test('a stale purge dialog cannot destroy a restored draft', async ({ page }) => {
  await signIn(page)
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const article = { id: 'trash-stale', title: '只存在于草稿中的记录', body: '保留这段文字' }
  const path = list + '/' + article.id
  const entry = await page.request.put(list, { headers, data: { article, publish: false } })
  const version = (await entry.json()).changedAt
  const action = (action: string, version: number) => page.request.post(path + '/actions', { headers, data: { action, version } })
  expect((await action('PURGE', version)).status()).toBe(409)
  await expect(await action('DELETE', version)).toBeOK()
  const trash: StudioPage = await (await page.request.get(list + '?status=trash&q=' + article.id)).json()
  expect(trash.total).toBe(1)
  const deleted = trash.items[0]!
  expect(deleted.draft!.purgeAt).toBe(deleted.changedAt + 30 * 86_400_000)
  expect((await page.request.post(path + '/actions', { data: { action: 'PURGE', version: deleted.changedAt } })).status()).toBe(403)
  await page.getByRole('button', { name: /^回收站/ }).click()
  const row = page.locator('.managed-post').filter({ hasText: article.title })
  const purge = row.getByRole('button', { name: '彻底删除' })
  await purge.click()
  const box = page.getByRole('dialog')
  await expect(box).toContainText('无法恢复')
  await expect(box.getByRole('button', { name: '取消' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(box).not.toBeVisible()
  await purge.click()
  await expect(await action('RESTORE', deleted.changedAt)).toBeOK()
  await box.getByRole('button', { name: '彻底删除' }).click()
  await expect(page.getByRole('alert')).toContainText('已不在回收站')
  await expect(row).toHaveCount(0)
  const restored = await (await page.request.get(path)).json()
  expect(restored.draft.body).toBe(article.body)
  await removeTestArticle(page, article.id, headers, restored.changedAt)
})
