import { expect, test, type Page } from '@playwright/test'
import { checkWidth, removeTestArticle, signIn } from './studio'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const row = (page: Page, name: string) => page.locator('article').filter({ hasText: name })

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error })
  await signIn(page)
})

test('project and series totals open the matching versions, without stale search or duplicate drafts', async ({ page }) => {
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const put = async (path: string, data: object) =>
    (await page.request.put('/api/admin/' + path, { headers, data, failOnStatusCode: true })).json()
  const original = await put('series', { name: '检索系统', summary: '倒排结构' })
  const next = await put('series', { name: '缓存实践', summary: '请求合并' })
  const versions = new Map<string, number>()
  try {
    for (const move of [true, false]) {
      const id = move ? 'group-move' : 'group-stay'
      const article = { id, title: move ? '迁移前的标题' : '同一专栏', body: '发布稿', project: 'needle', seriesId: original.id }
      const live = await put('articles', { article, publish: true })
      const draft = move ? { ...article, title: '迁移后的标题', project: 'rill', seriesId: next.id } : { ...article, title: '专栏内的修改稿' }
      const saved = await put('articles', { article: draft, publish: false, version: live.changedAt })
      versions.set(id, saved.changedAt)
    }

    await page.getByLabel('搜索文章').fill('上次的筛选')
    await page.getByRole('link', { name: '项目管理' }).click()
    await expect(page.getByRole('heading', { name: '项目管理' })).toBeVisible()
    await page.keyboard.press('/')
    await expect(page.getByLabel('搜索项目')).toBeFocused()
    await page.getByLabel('搜索项目').fill('nEeDLe')
    const project = page.locator('.project-list article').filter({ hasText: 'Needle' })
    await project.getByRole('link', { name: /篇记录/ }).click()
    await expect(page).toHaveURL(/\/admin\?project=needle$/)
    await expect(page.getByLabel('搜索文章')).toHaveValue('')
    await expect(row(page, '迁移前的标题')).toContainText('草稿归属已变更')
    await expect(row(page, '迁移后的标题')).toHaveCount(0)
    await page.getByRole('link', { name: '返回项目管理' }).click()
    await expect(project).toBeVisible()

    await page.getByRole('link', { name: '专栏管理' }).click()
    await page.getByLabel('搜索专栏').fill('倒排结构')
    const column = row(page, original.name)
    await expect(column).toContainText('公开 2 篇')
    await expect(column.getByRole('link', { name: /篇文章/ })).toHaveText('2 篇文章')
    await column.getByRole('button', { name: '编排目录' }).click()
    const dialog = page.getByRole('dialog', { name: '编排目录' })
    await expect(dialog.getByLabel('搜索可加入的文章')).toBeVisible()
    const titles = dialog.locator('li .title')
    await expect(titles).toHaveCount(2)
    const order = await titles.allTextContents()
    await button(page, '上移 ' + order[1]!.trim()).click()
    await expect(titles).toHaveText([...order].reverse())
    await button(page, '撤销编排').click()
    await expect(titles).toHaveText(order)
    await expect(button(page, '保存目录')).toBeDisabled()
    await button(page, '取消').click()
    await column.getByRole('link', { name: /篇文章/ }).click()
    await expect(page).toHaveURL('/admin?series=' + original.id)
    await expect(page.locator('.managed-post')).toHaveCount(2)
    await expect(row(page, '专栏内的修改稿')).toHaveCount(1)
    await expect(row(page, '迁移前的标题')).toHaveCount(1)
    await page.getByRole('link', { name: '返回专栏管理' }).click()
    await page.setViewportSize({ width: 320, height: 730 })
    await page.getByRole('button', { name: /^未公开/ }).click()
    await expect(column).not.toBeVisible()
    await checkWidth(page)
    await row(page, next.name).getByRole('link', { name: /1 篇文章/ }).click()
    await page.waitForURL('/admin?series=' + next.id)
    await page.reload()
    await expect(page.locator('.managed-post h2')).toHaveText(['迁移后的标题'])
    await checkWidth(page)
    await button(page, '清除筛选').click()
    await expect(page).toHaveURL(/\/admin$/)
    await expect(page.getByRole('link', { name: '返回专栏管理' })).toHaveCount(0)
  } finally {
    for (const [id, version] of versions) await removeTestArticle(page, id, headers, version)
    for (const item of [original, next]) {
      await expect(await page.request.delete('/api/admin/series/' + item.id + '?revision=' + item.revision, { headers })).toBeOK()
    }
  }
})

test('empty filter results still allow opening creation forms on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  for (const [path, name] of [['projects', '项目'], ['series', '专栏']] as const) {
    await page.goto('/admin/' + path)
    await page.getByLabel('搜索' + name).fill('empty-results-038')
    await expect(page.getByText('没有匹配的' + name)).toBeVisible()
    await button(page, '新建' + name).click()
    await expect(page.getByRole('dialog', { name: '新建' + name })).toBeVisible()
    await checkWidth(page)
    await button(page, '取消').click()
    await button(page, '清除筛选').click()
    await expect(page.getByLabel('搜索' + name)).toHaveValue('')
  }
})
