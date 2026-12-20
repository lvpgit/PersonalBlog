import { expect, test, type Page } from '@playwright/test'
import { checkWidth, signIn } from './studio'

async function search(page: Page, text: string) {
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox').fill(text)
}

test('search scopes keep the query, counts and keyboard selection in sync on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/')
  await expect(page.locator('.search-button')).toBeEnabled()
  const { total } = await (await page.request.get('/api/feed?q=needle')).json()
  expect(total).toBeGreaterThan(0)
  await search(page, 'needle')
  const options = page.getByRole('option')
  const scopes = page.getByRole('group', { name: '搜索范围' })
  await expect(options).toHaveCount(total + 1)
  await expect(scopes.getByRole('button', { name: /全部/ })).toContainText(String(total + 1))
  await scopes.getByRole('button', { name: /文章/ }).click()
  await expect(options).toHaveCount(total)
  await expect(options.first()).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ArrowDown')
  await scopes.getByRole('button', { name: /专栏/ }).click()
  await expect(options).toHaveCount(0)
  await expect(page.getByText('没有匹配的专栏', { exact: false })).toBeVisible()
  await scopes.getByRole('button', { name: /项目/ }).click()
  await expect(options).toHaveCount(1)
  await expect(options.locator('span mark')).toHaveText('Needle')
  await expect(page.getByRole('combobox')).toBeFocused()
  await checkWidth(page)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/projects\/needle$/)
})

test('search locates a match in folded code, supports a second jump and preserves the reading bookmark', async ({ page }) => {
  await signIn(page)
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const id = 'search-positions'
  const filler = '独立测试段落。'.repeat(10) + '\n\n'
  const code = '// 示例代码\n'.repeat(22) + '@Transactional(readOnly = true)\npublic void inspectOrder() {}\n'
  const body = '## 准备\n\n' + filler.repeat(10) + '~~~java\n' + code + '~~~\n\n' +
    filler.repeat(12) + '## 结果\n\n检查 `order.size()` 和 **C++**。\n\n' + filler.repeat(16)
  const article = { id, title: '查询事务', summary: '读取订单的示例', tags: ['只读事务'], body }
  const saved = await page.request.put('/api/admin/articles', { headers, data: { article, publish: true } })
  expect(saved.ok()).toBeTruthy()
  const version = (await saved.json()).changedAt
  const bookmark = 'personal-blog:reading:' + id
  const hit = () => page.evaluate(() => {
    const range = CSS.highlights.get('article-match')?.values().next().value as Range | undefined
    return range && { text: range.toString(), positioned: Math.abs(range.getBoundingClientRect().top - innerHeight / 3) < 8 }
  })
  try {
    await page.goto('/')
    await expect(page.locator('.search-button')).toBeEnabled()
    await page.evaluate(key => localStorage.setItem(key, '16'), bookmark)
    await search(page, '只读事务 @transactional')
    const option = page.getByRole('option')
    await expect(option.locator('p mark')).toHaveText('@Transactional')
    await expect(option.locator('p')).not.toContainText('~~~')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/articles\/search-positions$/)
    await expect(page.locator('[data-fold]')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('pre code')).toHaveText(code)
    await expect.poll(hit).toEqual({ text: '@Transactional', positioned: true })
    await expect.poll(() => page.evaluate(() => history.state.findText)).toBeNull()

    await search(page, 'inspectOrder()')
    await option.click()
    await expect.poll(hit).toEqual({ text: 'inspectOrder()', positioned: true })
    await search(page, 'order.size()')
    await option.click()
    await expect.poll(hit).toEqual({ text: 'order.size()', positioned: true })
    await page.keyboard.press('Escape')
    expect(await hit()).toBeUndefined()
    await page.locator('#reading-actions .back').click()
    await expect(page).toHaveURL(/\/articles$/)
    expect(await page.evaluate(key => localStorage.getItem(key), bookmark)).toBe('16')

    await page.setViewportSize({ width: 390, height: 844 })
    await search(page, '只读事务')
    await expect(option.locator('p mark')).toHaveText('只读事务')
    await page.keyboard.press('Escape')
    await page.goto('/articles?q=C%2B%2B')
    await expect(page.locator('.search-button')).toBeEnabled()
    const link = page.locator('.post-link[href="/articles/search-positions"]')
    await expect(link.locator('p mark')).toHaveText('C++')
    await link.click()
    await expect.poll(hit).toEqual({ text: 'C++', positioned: true })
    await checkWidth(page)
    await page.getByRole('link', { name: '返回文章列表' }).click()
    await expect(page).toHaveURL(/articles\?q=C%2B%2B/i)
  } finally {
    const response = await page.request.post('/api/admin/articles/' + id + '/actions', {
      headers, data: { action: 'DELETE', version },
    })
    expect(response.status()).toBe(204)
  }
})
