import { expect, test, type Page } from '@playwright/test'
import type { StudioPage } from '../app/utils/notebook'
import { checkWidth, signIn } from './studio'

const list = '/api/admin/articles'
const title = '查询练习 · '
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('editing keeps the selected page and filters, deleting the last item returns to a valid page', async ({ page }) => {
  await signIn(page)
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  const headers = { 'X-CSRF-TOKEN': csrfToken }
  const data = { name: '分页样例', summary: '' }
  const column = await (await page.request.put('/api/admin/series', { headers, data })).json()
  const versions = new Map<string, number>()
  try {
    for (let i = 1; i <= 21; i++) {
      const id = 'studio-page-' + i
      const article = { id, title: title + i, body: '仅编辑页读取', project: 'needle', tags: ['StudioPage'], seriesId: column.id }
      const response = await page.request.put(list, { headers, data: { article, publish: true } })
      await expect(response).toBeOK()
      versions.set(id, (await response.json()).changedAt)
    }
    const draft = { id: 'studio-page-21', title: '待同步的修订', body: '草稿正文', tags: ['studiopage'] }
    const change = await page.request.put(list, {
      headers, data: { article: draft, publish: false, version: versions.get(draft.id) },
    })
    await expect(change).toBeOK()
    versions.set(draft.id, (await change.json()).changedAt)
    const result: StudioPage = await (await page.request.get(list)).json()
    expect(result.pageSize).toBe(20)
    expect(result.items).toHaveLength(20)
    expect(result.items[0]!.published).not.toHaveProperty('body')
    expect(result.items[0]!.draft).not.toHaveProperty('body')
    expect(result.tags).toEqual(expect.arrayContaining(['StudioPage', 'studiopage']))
    await page.reload()
    await page.getByRole('button', { name: /^已发布/ }).click()
    await page.getByLabel('按项目筛选').selectOption('needle')
    await page.getByLabel('按专栏筛选').selectOption(column.id)
    await page.getByLabel('按标签筛选').selectOption('StudioPage')
    const search = page.getByLabel('搜索文章')
    await search.fill('查询练习')
    const rows = page.locator('.managed-post')
    await expect(page.locator('.columns')).toContainText('21 篇')
    await expect(rows).toHaveCount(20)
    await page.setViewportSize({ width: 360, height: 740 })
    await checkWidth(page)
    await button(page, '下一页').click()
    await expect(rows).toHaveCount(1)
    await expect(rows.locator('h2')).toHaveText(title + '1')
    await rows.getByRole('link', { name: '编辑' }).click()
    await expect(page.getByLabel('文章标题')).toHaveValue(title + '1')
    await page.getByRole('link', { name: '返回文章管理' }).click()
    await expect(search).toHaveValue('查询练习')
    await expect(page.getByLabel('按标签筛选')).toHaveValue('StudioPage')
    await expect(page.getByLabel('按专栏筛选')).toHaveValue(column.id)
    await expect(page.getByLabel('按项目筛选')).toHaveValue('needle')
    await expect(page.getByRole('button', { name: /^已发布/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toHaveCount(1)
    await expect(page.locator('.pager .compact')).toHaveText('2 / 2')
    await checkWidth(page)
    await rows.getByRole('button', { name: /更多操作/ }).click()
    await rows.getByRole('button', { name: '删除文章' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '删除文章' }).click()
    await expect(rows).toHaveCount(20)
    versions.delete('studio-page-1')
    await expect(page.locator('.pager')).toHaveCount(0)
    await search.fill('未命中')
    await expect(page.getByText('没有匹配的文章。')).toBeVisible()
    await page.locator('.filters .reset').click()
    await expect(rows).toHaveCount(20)
    await expect(search).toHaveValue('')
  } finally {
    for (const [id, version] of versions) {
      await expect(await page.request.post(list + '/' + id + '/actions', {
        headers, data: { action: 'DELETE', version },
      })).toBeOK()
    }
    await expect(await page.request.delete('/api/admin/series/' + column.id + '?revision=' + column.revision, { headers })).toBeOK()
  }
})

test('management queries require a session and project and series screens only fetch relevant records', async ({ page, request }) => {
  for (const path of [list + '?page=1', '/api/admin/projects/counts', '/api/admin/series/counts',
    '/api/admin/series/candidates', '/api/admin/series/example/chapters']) {
    expect((await request.get(path)).status()).toBe(401)
  }
  await signIn(page)
  for (const query of ['page=0', 'status=invalid']) {
    expect((await page.request.get(list + '?' + query)).status()).toBe(400)
  }
  const paths: string[] = []
  page.on('request', req => { if (req.method() === 'GET') paths.push(new URL(req.url()).pathname) })
  await page.goto('/admin/projects')
  const project = page.locator('article').filter({ hasText: 'Needle' })
  await expect(project).toBeVisible()
  expect(paths).toContain('/api/admin/projects/counts')
  expect(paths).not.toContain('/api/admin/projects/needle/records')
  await project.getByRole('button', { name: '编辑' }).click()
  await expect(page.getByLabel('代表文章', { exact: true })).toBeEnabled()
  expect(paths).toContain('/api/admin/projects/needle/records')
  await page.goto('/admin/series')
  await expect(page.getByRole('heading', { name: '专栏管理' })).toBeVisible()
  expect(paths).toContain('/api/admin/series/counts')
  expect(paths).not.toContain('/api/admin/series/candidates')
  expect(paths).not.toContain(list)
})
