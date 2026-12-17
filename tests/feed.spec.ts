import { expect, test } from '@playwright/test'
import { checkWidth, signIn } from './studio'

test('a filtered page survives reload and back navigation, and search reaches older posts', async ({ page, request }) => {
  await signIn(page)
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  const headers = { 'X-CSRF-TOKEN': csrfToken }
  const created = new Map<string, number>()
  const tag = '分页测试'
  try {
    for (let i = 1; i <= 12; i++) {
      const id = 'feed-test-' + i
      const article = { id, title: '分页记录 ' + i, tags: [tag], body: '检索正文 ' + (i === 1 ? '最早一篇' : '') }
      const response = await page.request.put('/api/admin/articles', { headers, data: { article, publish: true } })
      expect(response.ok()).toBeTruthy()
      created.set(id, (await response.json()).changedAt)
    }
    const path = '/articles?tag=' + encodeURIComponent(tag)
    const html = await (await request.get(path)).text()
    expect(html).toContain('feed-test-12')
    expect(html).not.toContain('feed-test-1"')
    expect((await request.get('/api/feed?page=0')).status()).toBe(400)
    expect((await request.get('/api/feed?type=invalid')).status()).toBe(400)
    expect(await (await request.get('/api/articles?q=' + encodeURIComponent(tag))).json()).toHaveLength(12)

    const sitemap = await (await request.get('/sitemap.xml')).text()
    expect(sitemap).toContain('<loc>https://blog.example/articles?page=2</loc>')
    expect(sitemap).not.toMatch(/\?q=|\?tag=|\?type=/)
    await page.goto('/articles?page=2&from=home')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://blog.example/articles?page=2')
    const links = page.locator('.post-link')
    const pager = page.getByRole('navigation', { name: '文章分页' })
    await page.goto(path)
    await expect(links).toHaveCount(10)
    await expect(pager.getByRole('link', { name: '第 2 页' })).toBeVisible()
    await expect(pager.locator('[aria-current="page"]')).toHaveText('1')
    await page.setViewportSize({ width: 320, height: 680 })
    await checkWidth(page)
    await pager.getByRole('link', { name: '下一页' }).click()
    await expect(page).toHaveURL(/page=2$/)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
    await expect(links).toHaveCount(2)
    await expect(pager.locator('[aria-current="page"]')).toHaveText('2')
    await page.reload()
    await expect(links.last()).toHaveAttribute('href', '/articles/feed-test-1')
    await checkWidth(page)
    await links.last().click()
    await expect(page.locator('article h1')).toHaveText('分页记录 1')
    await page.goBack()
    await expect(links).toHaveCount(2)
    await pager.getByRole('link', { name: '上一页' }).click()
    await expect(links).toHaveCount(10)
    await expect(page).not.toHaveURL(/page=/)
    await page.goto('/articles?page=2')
    await page.getByRole('link', { name: '项目记录', exact: true }).click()
    await expect(page).toHaveURL(/articles\?type=projects$/)
    await expect(pager).toHaveCount(0)
    await page.keyboard.press('Control+k')
    await expect(page.getByRole('option').filter({ hasText: '分页记录' })).toHaveCount(3)
    await page.getByRole('combobox').fill('最早一篇')
    const match = page.getByRole('option')
    await expect(match).toHaveCount(1)
    await expect(match.locator('span')).toHaveText('分页记录 1')
    await expect(match.locator('small')).toHaveText('文章')
    await page.getByRole('combobox').fill('检索正文')
    await page.getByRole('link', { name: '查看全部 12 篇匹配文章' }).click()
    await expect(links).toHaveCount(10)
    await pager.getByRole('link', { name: '下一页' }).click()
    await expect(links.last()).toHaveAttribute('href', '/articles/feed-test-1')
    await checkWidth(page)
  } finally {
    for (const [id, version] of created) {
      const response = await page.request.post('/api/admin/articles/' + id + '/actions', {
        headers, data: { action: 'DELETE', version },
      })
      expect(response.status()).toBe(204)
    }
  }
})
