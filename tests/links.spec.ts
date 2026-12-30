import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { checkWidth, removeTestArticle, signIn } from './studio'

const check = '/api/admin/links/check'
const csrf = async (client: APIRequestContext) => ({ 'X-CSRF-TOKEN': (await (await client.get('/api/session')).json()).csrfToken })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const selection = (area: HTMLTextAreaElement) => area.value.slice(area.selectionStart, area.selectionEnd)

test('author can insert a site result, undo, cancel and still use normal Markdown links', async ({ page }) => {
  await signIn(page)
  await page.goto('/admin/write/new')
  const body = page.getByLabel('正文', { exact: true })
  const box = page.getByRole('dialog', { name: '插入站内链接', includeHidden: true })
  await body.fill('查看项目')
  await body.selectText()
  await button(page, '插入站内链接').click()
  const input = box.getByRole('combobox')
  await expect(input).toBeFocused()
  await input.fill('needle')
  await box.getByRole('button', { name: /^项目/ }).click()
  await expect(box.getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(body).toHaveValue('[查看项目](/projects/needle)')
  await expect(body).toBeFocused()
  await body.press('Control+z')
  await expect(body).toHaveValue('查看项目')
  await body.selectText()
  await body.press('Control+Shift+k')
  await expect(box).toBeVisible()
  await page.keyboard.press('Escape')
  // 原生弹窗先归还焦点，关闭事件随后才会恢复原选区并卸载弹窗。
  await expect(box).not.toBeAttached()
  await expect(body).toBeFocused()
  expect(await body.evaluate(selection)).toBe('查看项目')
  await body.press('Control+k')
  await expect(body).toHaveValue('[查看项目](https://)')
  expect(await body.evaluate(selection)).toBe('https://')
  await body.fill('')
  await button(page, '插入站内链接').click()
  await input.fill('从零写一个全文搜索引擎')
  await box.getByRole('option').filter({ hasText: '从零写一个全文搜索引擎' }).first().click()
  await expect(body).toHaveValue('[从零写一个全文搜索引擎](/articles/build-a-search-engine)')
  await button(page, '分屏').click()
  await expect(page.locator('.prose a')).toHaveAttribute('href', '/articles/build-a-search-engine')
  await expect(page).toHaveURL(/\/admin\/write\/new$/)
})

test('links are checked once per destination and a warning selects the right occurrence', async ({ page }) => {
  await signIn(page)
  await page.goto('/admin/write/new')
  const requests: string[][] = []
  page.on('request', req => {
    if (new URL(req.url()).pathname === check) requests.push(req.postDataJSON().paths)
  })
  const body = page.getByLabel('正文', { exact: true })
  const problem = '/articles/missing-post'
  const first = '[甲](' + problem + ')'
  const second = 'https://blog.example' + problem + '?source=link#第二节'
  await body.fill(['[项目](/projects/needle) [外站](https://outside.example/articles/gone)',
    '`[代码](/articles/ignore)`', '同一段 ' + first + '，另见 [乙](<' + second + '> "保留标题")'].join('\n'))
  await button(page, '发布文章').click()
  const box = page.getByRole('dialog', { name: '发布检查' })
  const issues = box.getByRole('list', { name: '站内链接' })
  await expect(issues.getByRole('button')).toHaveCount(2)
  expect(requests).toEqual([['/projects/needle', problem]])
  await issues.getByRole('button', { name: /第 3 行.*乙.*不存在/ }).click()
  await expect(body).toBeFocused()
  expect(await body.evaluate(selection)).toBe(second)
  const before = await body.inputValue()
  await body.press('Control+Shift+k')
  const replace = page.getByRole('dialog', { name: '替换链接地址' })
  await replace.getByRole('combobox').fill('needle')
  await replace.getByRole('button', { name: /^项目/ }).click()
  await replace.getByRole('option').click()
  await expect(body).toHaveValue(before.replace(second, '/projects/needle'))
  await body.press('Control+z')
  await expect(body).toHaveValue(before)
  await body.fill('[已修正](/projects/needle)')
  await button(page, '发布检查').click()
  await expect(box).toContainText('1 处均可访问')
  await button(page, '返回编辑').click()
  await body.fill('`[文字](/articles/wrong)` [本节](#heading-标题) [外部](https://example.net)')
  await button(page, '发布检查').click()
  await expect(box).toBeVisible()
  await expect(box).not.toContainText('站内链接')
  expect(requests).toHaveLength(2)
})

test('only public series can be picked on mobile, then withdrawal invalidates both destinations', async ({ page }) => {
  await signIn(page)
  const headers = await csrf(page.request)
  const catalog = '/api/admin/series'
  const name = '站内引用专栏'
  const column = await (await page.request.put(catalog, { headers, data: { name, summary: '' } })).json()
  const article = { id: 'check-links-series', title: '站内引用原稿', body: '公开内容', seriesId: column.id }
  const path = '/api/admin/articles/' + article.id
  try {
    const saved = await page.request.put('/api/admin/articles', { headers, data: { article, publish: true } })
    await expect(saved).toBeOK()
    await page.setViewportSize({ width: 320, height: 740 })
    await page.goto('/admin/write/new')
    const body = page.getByLabel('正文', { exact: true })
    await button(page, '更多格式').click()
    await button(page, '插入站内链接').click()
    const picker = page.getByRole('dialog', { name: '插入站内链接' })
    await picker.getByRole('button', { name: /^专栏/ }).click()
    await checkWidth(page)
    await picker.getByRole('option', { name: new RegExp(name) }).click()
    const link = '[' + name + '](/series/' + column.id + ')'
    await expect(body).toHaveValue(link)
    await body.fill(link + ' [文章](/articles/' + article.id + ')')
    await button(page, '发布检查').click()
    await expect(page.getByRole('dialog')).toContainText('2 处均可访问')
    await button(page, '返回编辑').click()

    await expect(await page.request.post(path + '/actions', {
      headers, data: { action: 'WITHDRAW', version: (await saved.json()).changedAt },
    })).toBeOK()
    await page.getByLabel('文章标题').fill('定时前核对链接')
    await button(page, '定时发布').click()
    const modal = page.getByRole('dialog', { name: '定时发布' })
    await expect(modal).toContainText('专栏暂无公开文章')
    await expect(modal).toContainText('文章已撤回')
    await expect(button(page, '仍然定时')).toBeEnabled()
    await checkWidth(page)
    await button(page, '返回编辑').click()
    await page.getByLabel('文章标题').clear()
  } finally {
    const current = await page.request.get(path)
    if (current.ok()) await removeTestArticle(page, article.id, headers, (await current.json()).changedAt)
    const series = await (await page.request.get(catalog)).json()
    const version = series.find((item: { id: string }) => item.id === column.id).revision
    await expect(await page.request.delete(catalog + '/' + column.id + '?revision=' + version, { headers })).toBeOK()
  }
})

test('the link check is author-only and accepts bounded internal paths, never remote URLs', async ({ page, request }) => {
  const data = { paths: ['/projects/needle', '/articles/check-links-missing'] }
  expect((await request.post(check, { headers: await csrf(request), data })).status()).toBe(401)
  await signIn(page)
  expect((await page.request.post(check, { data })).status()).toBe(403)
  const headers = await csrf(page.request)
  for (const paths of [[], ['/admin'], ['/projects/../profile'], ['https://outside.example/'], Array(101).fill('/articles/a')]) {
    expect((await page.request.post(check, { headers, data: { paths } })).status()).toBe(400)
  }
  expect(await (await page.request.post(check, { headers, data })).json()).toEqual({
    '/projects/needle': 'public', '/articles/check-links-missing': 'missing',
  })
})

test('an interrupted second batch keeps the original text and can be rechecked', async ({ page }) => {
  await signIn(page)
  await page.goto('/admin/write/new')
  const batches: number[] = []
  await page.route('**' + check, route => {
    batches.push(route.request().postDataJSON().paths.length)
    if (batches.length === 2) return route.fulfill({ status: 503 })
    return route.continue()
  })
  const body = page.getByLabel('正文', { exact: true })
  const text = Array.from({ length: 101 }, (_, i) => `[资料${i}](/articles/batch-link-${i})`).join('\n')
  await body.fill(text)
  await button(page, '发布文章').click()
  await expect(page.getByText(/发布检查未完成/)).toBeVisible()
  await expect(body).toHaveValue(text)
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await button(page, '发布检查').click()
  const issues = page.getByRole('list', { name: '站内链接' })
  await expect(issues.getByRole('button')).toHaveCount(101)
  expect(batches).toEqual([100, 1, 100, 1])
  await issues.getByRole('button').last().click()
  await expect.poll(() => body.evaluate(selection)).toBe('/articles/batch-link-100')
})
