import { expect, type Page } from '@playwright/test'
import type { StudioPage } from '../app/utils/notebook'

export async function checkWidth(page: Page) {
  await page.evaluate(async () => { await document.fonts.ready })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

export async function enter(page: Page) {
  await page.getByLabel('账号').fill('author')
  await page.getByLabel('密码').fill(process.env.BLOG_TEST_PASSWORD!)
  await page.getByRole('button', { name: '登录', exact: true }).click()
}

export async function signIn(page: Page) {
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/login$/)
  await enter(page)
  await page.waitForURL('/admin')
  await expect(page.getByRole('heading', { name: '文章管理' })).toBeVisible()
}

// 同一组用例会复用文章编号，清理时要用移入回收站后的新版本号。
export async function removeTestArticle(page: Page, id: string, headers: Record<string, string>, version?: number) {
  const list = '/api/admin/articles'
  const path = list + '/' + id + '/actions'
  if (version !== undefined) {
    const moved = await page.request.post(path, { headers, data: { action: 'DELETE', version } })
    expect(moved.status()).toBe(204)
  }
  const trash: StudioPage = await (await page.request.get(list, { params: { status: 'trash', q: id } })).json()
  const entry = trash.items.find(row => (row.draft || row.published)?.id === id)!
  const removed = await page.request.post(path, { headers, data: { action: 'PURGE', version: entry.changedAt } })
  expect(removed.status()).toBe(204)
}
