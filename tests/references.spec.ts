import { expect, test, type Page } from '@playwright/test'
import { checkWidth, removeTestArticle, signIn } from './studio'

const api = '/api/admin/links/'
const row = (page: Page, title: string) => page.locator('article').filter({ hasText: title })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const selection = (area: HTMLTextAreaElement) => area.value.slice(area.selectionStart, area.selectionEnd)

async function action(page: Page, title: string, name: string) {
  const item = row(page, title)
  await item.getByRole('button', { name: /更多操作/ }).click()
  await item.getByRole('button', { name, exact: true }).click()
}

async function author(page: Page) {
  await signIn(page)
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const put = async (path: string, data: object) =>
    (await page.request.put('/api/admin/' + path, { headers, data, failOnStatusCode: true })).json()
  return { headers, put }
}

test('link metadata, batched text and cached references remain author-only', async ({ page, request }) => {
  await signIn(page)
  for (const suffix of ['sources', 'sources?ids=build-a-search-engine', 'references']) {
    const response = await page.request.get(api + suffix)
    await expect(response).toBeOK()
    const result = await response.json()
    if (suffix === 'sources') expect(result.every((item: object) => !('body' in item))).toBe(true)
    if (suffix.includes('?')) expect(result[0].body.length).toBeGreaterThan(0)
    if (suffix === 'references') {
      expect(result.total).toBeGreaterThan(0)
      expect(response.headers()['cache-control']).toContain('no-store')
    }
    expect((await request.get(api + suffix)).status()).toBe(401)
  }
  for (const ids of ['../admin', Array(17).fill('needle').join(',')]) {
    expect((await page.request.get(api + 'sources', { params: { ids } })).status()).toBe(400)
  }
})

test('the public report ignores private edits and locates a moved duplicate without replacing a draft', async ({ page }) => {
  const { headers, put } = await author(page)
  const id = 'ref-source'
  const first = '[甲](/articles/ref-gone)'
  const second = '[乙](https://blog.example/articles/ref-gone?from=post#two)'
  const title = '引用来源的发布稿'
  const body = [first + ' ' + second, '[公开](/projects/needle)', '`[代码](/articles/sample)`', '[外站](https://example.net/projects/other)'].join('\n')
  const draft = ['[草稿独有](/articles/draft-link)', '', second, first].join('\n')
  const saved = await put('articles', { article: { id, title, body }, publish: true })
  let version = saved.changedAt
  try {
    version = (await put('articles', { article: { id, title: '引用来源的草稿', body: draft }, version, publish: false })).changedAt
    await page.getByRole('link', { name: '站内链接' }).click()
    await page.getByLabel('搜索链接').fill(title)
    await expect(row(page, title)).toHaveCount(3)
    await page.getByRole('button', { name: /^需修复/ }).click()
    await expect(row(page, title)).toHaveCount(2)
    await row(page, '乙').getByRole('link', { name: '定位原文' }).click()
    const field = page.getByLabel('正文', { exact: true })
    await expect(field).toHaveValue(draft)
    await expect.poll(() => field.evaluate(selection)).toBe('https://blog.example/articles/ref-gone?from=post#two')
    await page.getByRole('link', { name: '返回站内链接' }).click()
    await expect(row(page, '甲')).toBeVisible()
    version = (await put('articles', { article: { id, title, body: '链接已经处理' }, version, publish: false })).changedAt
    await row(page, '甲').getByRole('link', { name: '定位原文' }).click()
    await expect(page.getByText(/当前稿件中找不到/)).toBeVisible()
    await expect(field).toHaveValue('链接已经处理')
    version = (await put('articles', { article: { id, title, body: '链接已经处理' }, version, publish: true })).changedAt
    await page.getByRole('link', { name: '返回站内链接' }).click()
    await expect(button(page, '重新检查')).toBeEnabled()
    await expect(row(page, title)).toHaveCount(0)
  } finally {
    await removeTestArticle(page, id, headers, version)
  }
})

test('incoming links and impact warnings follow project, article and last public chapter visibility', async ({ page }) => {
  const { headers, put } = await author(page)
  const get = async (path: string) => (await page.request.get('/api/admin/' + path)).json()
  const original = await get('portfolio')
  const project = { ...original.projects[0], id: 'ref-project', name: '引用测试项目', hidden: false, leadArticleId: null }
  await put('projects', { revision: original.revision, project, featured: false })
  const column = await put('series', { name: '引用测试专栏', summary: '' })
  const chapter = { id: 'ref-chapter', title: '引用测试篇目', project: project.id, seriesId: column.id, body: '[自身](/projects/ref-project)' }
  const outside = { id: 'ref-outside', title: '专栏外的文章', body: '[篇目](/articles/ref-chapter) [项目](/projects/ref-project) [专栏](/series/' + column.id + ')' }
  const versions = new Map<string, number>()
  const dialog = page.getByRole('dialog')
  try {
    for (const article of [chapter, outside]) versions.set(article.id, (await put('articles', { article, publish: true })).changedAt)
    await page.goto('/admin')
    await action(page, chapter.title, '查看引用')
    await expect(row(page, outside.title)).toHaveCount(1)
    await expect(page.locator('.target')).toContainText('/articles/ref-chapter')
    await page.goto('/admin')
    await page.route(/\/links\/references\?impact=/, route => route.fulfill({ status: 503 }), { times: 1 })
    await action(page, chapter.title, '撤回发布')
    await expect(dialog).toContainText('未能确认引用影响')
    await dialog.getByRole('button', { name: '重新检查' }).click()
    await expect(dialog).toContainText('1 篇公开文章中的 2 处链接将失效')
    await button(page, '取消').click()
    await page.setViewportSize({ width: 320, height: 710 })
    await page.goto('/admin/series')
    await expect(row(page, column.name)).toBeVisible()
    await checkWidth(page)
    await row(page, column.name).getByRole('link', { name: '查看引用' }).click()
    await expect(row(page, outside.title)).toContainText('/series/' + column.id)
    await page.goto('/admin/projects')
    await action(page, project.name, '查看引用')
    await expect(page.locator('.references article')).toHaveCount(2)
    await checkWidth(page)
    await page.goto('/admin/projects')
    await action(page, project.name, '删除项目')
    await expect(dialog).toContainText('2 篇公开文章中的 2 处链接将失效')
    await button(page, '取消').click()
    await row(page, project.name).getByRole('button', { name: '编辑', exact: true }).click()
    await page.getByRole('radio', { name: '仅自己可见' }).check()
    await expect(dialog).toContainText('1 篇公开文章中的 3 处链接将失效')
    await page.keyboard.press('Escape')
    await action(page, project.name, '隐藏项目')
    await expect(dialog).toContainText('1 篇公开文章中的 3 处链接将失效')
    await expect(dialog.locator('.impact')).toContainText(outside.title)
    await expect(dialog.locator('.impact')).not.toContainText(chapter.title)
    await dialog.getByRole('button', { name: '隐藏项目' }).click()
    await expect(dialog).not.toBeVisible()
    await page.goto('/admin/links')
    await page.getByLabel('搜索链接').fill(outside.title)
    await expect(page.locator('.references .warning')).toHaveText(['所属项目已隐藏', '项目已隐藏', '专栏暂无公开文章'])
    await checkWidth(page)
    await put('projects', { revision: (await get('portfolio')).revision, project, featured: false })
    await button(page, '重新检查').click()
    await expect(page.locator('.references .visible')).toHaveCount(3)
  } finally {
    for (const [id, version] of versions) await removeTestArticle(page, id, headers, version)
    const series = await get('series')
    const revision = series.find((item: { id: string }) => item.id === column.id).revision
    await expect(await page.request.delete('/api/admin/series/' + column.id + '?revision=' + revision, { headers })).toBeOK()
    await expect(await page.request.delete('/api/admin/projects/' + project.id + '?revision=' + (await get('portfolio')).revision, { headers })).toBeOK()
  }
})

test('reverse lookup checks just its target and a partial scan can be retried and paged', async ({ page }) => {
  const { headers, put } = await author(page)
  const id = 'ref-batches'
  const title = '分批检查示例'
  const body = Array.from({ length: 101 }, (_, i) => `[资料${i}](/articles/ref-gone-${i})`).join('\n')
  const saved = await put('articles', { article: { id, title, body }, publish: true })
  const batches: string[][] = []
  try {
    await page.route('**/api/admin/links/check', route => {
      batches.push(route.request().postDataJSON().paths)
      return batches.length === 3 ? route.fulfill({ status: 503 }) : route.continue()
    })
    await page.goto('/admin/links?target=articles/ref-gone-100')
    await expect(row(page, title)).toContainText('第 101 行')
    expect(batches).toEqual([['/articles/ref-gone-100']])
    await page.getByRole('link', { name: '全部链接' }).click()
    await page.getByLabel('搜索链接').fill(title)
    await expect(page.getByRole('alert')).toContainText('链接检查未完成')
    await expect(page.getByText('没有匹配的链接')).not.toBeVisible()
    await expect(row(page, title)).toHaveCount(0)
    await button(page, '重新检查').click()
    await expect(row(page, title)).toHaveCount(20)
    await button(page, '第 6 页').click()
    await expect(row(page, title)).toContainText('资料100')
    await page.getByLabel('搜索链接').fill('ref-gone-52')
    await expect(row(page, title)).toContainText('第 53 行')
    await expect(page.locator('.pager')).not.toBeVisible()
  } finally {
    await removeTestArticle(page, id, headers, saved.changedAt)
  }
})
