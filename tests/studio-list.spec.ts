import { readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { expect, test, type Page } from '@playwright/test'
import type { StudioPage } from '../app/utils/notebook'
import { checkWidth, removeTestArticle, signIn } from './studio'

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
    await page.getByRole('button', { name: '筛选文章' }).click()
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
    await rows.getByRole('button', { name: '移入回收站' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '移入回收站' }).click()
    await expect(rows).toHaveCount(20)
    versions.delete('studio-page-1')
    await removeTestArticle(page, 'studio-page-1', headers)
    await expect(page.locator('.pager')).toHaveCount(0)
    await search.fill('未命中')
    await expect(page.getByText('没有匹配的文章。')).toBeVisible()
    await page.locator('.filters .reset').click()
    await expect(rows).toHaveCount(20)
    await expect(search).toHaveValue('')
  } finally {
    for (const [id, version] of versions) await removeTestArticle(page, id, headers, version)
    await expect(await page.request.delete('/api/admin/series/' + column.id + '?revision=' + column.revision, { headers })).toBeOK()
  }
})

test('management queries require a session and project and series screens only fetch relevant records', async ({ page, request }) => {
  for (const path of [list + '?page=1', '/api/admin/projects/counts', '/api/admin/series/counts',
    '/api/admin/series/candidates', '/api/admin/series/example/chapters']) {
    expect((await request.get(path)).status()).toBe(401)
  }
  await signIn(page)
  for (const query of ['page=0', 'status=invalid', 'sort=invalid']) {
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

test('studio navigation collapses on desktop, the phone drawer closes and Escape returns focus', async ({ page }) => {
  await signIn(page)
  const nav = page.getByRole('navigation', { name: '写作台导航' })
  const before = (await nav.boundingBox())!.width
  await button(page, '收起导航').click()
  expect((await nav.boundingBox())!.width).toBeLessThan(before)
  await nav.getByRole('link', { name: '项目管理' }).click()
  await expect(page.getByRole('heading', { name: '项目管理' })).toBeVisible()
  await page.keyboard.press('Control+Backslash')
  await expect(button(page, '收起导航')).toBeVisible()
  await page.setViewportSize({ width: 360, height: 720 })
  const opener = button(page, '打开写作台导航')
  await opener.click()
  await expect(nav).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await opener.click()
  await nav.getByRole('link', { name: '文章管理' }).click()
  await expect(nav).toBeHidden()
  await expect(page.getByRole('heading', { name: '文章管理' })).toBeVisible()
  await checkWidth(page)
})

test('batch downloads use the displayed revision, preserve duplicate names and restore privately', async ({ page, request }) => {
  await signIn(page)
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const title = '同名打包测试'
  const entries = ['batch-a', 'batch-b'].map(id => ({ id, title, body: '发布内容 ' + id }))
  const rows = page.locator('.managed-post')
  const download = async () => {
    await page.getByLabel('全选本页文章').check()
    const file = page.waitForEvent('download')
    await button(page, '批量导出').click()
    const archive = unzipSync(await readFile(await (await file).path()))
    expect(Object.keys(archive)).toHaveLength(2)
    return Object.values(archive).map(data => strFromU8(data).split('\n').at(-1)).sort()
  }
  try {
    for (const article of entries) {
      const result = await page.request.put(list, { headers, data: { article, publish: true } })
      await expect(result).toBeOK()
      await expect(await page.request.put(list, { headers, data: {
        article: { ...article, body: '草稿内容 ' + article.id }, version: (await result.json()).changedAt, publish: false,
      } })).toBeOK()
    }
    await page.keyboard.press('/')
    await expect(page.getByLabel('搜索文章')).toBeFocused()
    await page.getByLabel('搜索文章').fill(title)
    await expect(rows).toHaveCount(2)
    expect(await download()).toEqual(['草稿内容 batch-a', '草稿内容 batch-b'])
    await page.getByRole('button', { name: /^已发布/ }).click()
    await expect(rows).toHaveCount(2)
    expect(await download()).toEqual(['发布内容 batch-a', '发布内容 batch-b'])
    await page.getByLabel('全选本页文章').check()
    await page.getByLabel('文章排序').selectOption('old')
    await expect(page.locator('.batch')).toHaveCount(0)
    await expect(rows.first().locator('h2 a')).toHaveAttribute('href', '/admin/write/batch-a')
    await page.setViewportSize({ width: 820, height: 900 })
    await page.getByLabel('文章排序').selectOption('published')
    await expect(page.locator('.time-label')).toContainText('发布日期')
    await expect(rows.first().locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/)
    await page.getByLabel('文章排序').selectOption('views')
    await expect(rows.first().locator('.views')).toBeVisible()
    await checkWidth(page)
    for (const { id } of entries) {
      const path = list + '/' + id
      const version = (await (await page.request.get(path)).json()).changedAt
      await expect(await page.request.post(path + '/actions', { headers, data: { action: 'DELETE', version } })).toBeOK()
    }
    await page.setViewportSize({ width: 320, height: 720 })
    await page.getByRole('button', { name: /^回收站/ }).click()
    await page.getByLabel('搜索文章').fill(title)
    await expect(rows).toHaveCount(2)
    await button(page, '批量选择').click()
    await page.getByLabel('本页全选').check()
    await checkWidth(page)
    await button(page, '批量恢复').click()
    const box = page.getByRole('dialog')
    await expect(box).toContainText('仅自己可见')
    await box.getByRole('button', { name: '批量恢复' }).click()
    await expect(rows).toHaveCount(0)
    for (const { id } of entries) expect((await request.get('/api/articles/' + id)).status()).toBe(404)
  } finally {
    for (const { id } of entries) {
      const result = await page.request.get(list + '/' + id)
      await removeTestArticle(page, id, headers, result.ok() ? (await result.json()).changedAt : undefined)
    }
  }
})
