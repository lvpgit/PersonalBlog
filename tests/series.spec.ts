import { expect, test, type Page } from '@playwright/test'
import type { ManagedSeries, StudioPage } from '../app/utils/notebook'
import { checkWidth, signIn } from './studio'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const seriesList = async (page: Page): Promise<ManagedSeries[]> => (await page.request.get('/api/admin/series')).json()
const headers = async (page: Page) => ({ 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken })

async function create(page: Page, name: string) {
  await button(page, '新建专栏').click()
  await page.getByLabel('专栏名称').fill(name)
  await page.getByLabel('专栏简介').fill('从基础概念到实际项目')
  await button(page, '创建专栏').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return (await seriesList(page)).find(s => s.name === name)!.id
}

test.beforeEach(async ({ page }) => { await signIn(page) })

test.afterEach(async ({ page }) => {
  const auth = await headers(page)
  for (const item of await seriesList(page)) {
    if (item.name.startsWith('测试专栏')) {
      await page.request.delete('/api/admin/series/' + item.id + '?revision=' + item.revision, { headers: auth })
    }
  }
  const { items }: StudioPage = await (await page.request.get('/api/admin/articles?q=专栏测试')).json()
  for (const entry of items) {
    const article = (entry.published ?? entry.draft)!
    if (article.title.startsWith('专栏测试')) {
      await page.request.post('/api/admin/articles/' + article.id + '/actions', {
        headers: auth, data: { action: 'DELETE', version: entry.changedAt },
      })
    }
  }
})

test('writer creates an independent series, previews a draft and publishes a project article', async ({ page, request }) => {
  await page.getByRole('link', { name: '写文章' }).click()
  const name = '测试专栏 · 搜索引擎'
  const id = await create(page, name)
  const path = '/series/' + id
  await expect(page.getByLabel('所属专栏')).toHaveValue(id)
  await page.getByLabel('所属项目').selectOption('needle')
  await page.getByLabel('文章标题').fill('专栏测试 · 倒排索引')
  await page.getByLabel('正文').fill('## 编码\n\n压缩文档编号。')
  await button(page, '保存草稿').click()
  await expect(page).toHaveURL(/\/admin\/write\/(?!new)/)
  await page.reload()
  await expect(page.getByLabel('所属专栏')).toHaveValue(id)
  await button(page, '访客预览').click()
  const view = page.frameLocator('iframe[title="访客页面"]')
  await expect(view.locator('.series-link')).toContainText(name + ' · 第 1 / 1 篇')
  await expect(view.locator('.article-heading')).toContainText('Needle')
  await view.locator('.series-link').click()
  await expect(view.getByText('预览时不会打开其他链接')).toBeVisible()
  await button(page, '返回编辑').click()
  for (const url of [path, '/api' + path]) expect((await request.get(url)).status()).toBe(404)
  for (const url of ['/', '/series', '/api/portfolio', '/sitemap.xml']) {
    const text = await (await request.get(url)).text()
    expect(text).not.toContain(name)
    expect(text).not.toContain(id)
  }
  await button(page, '发布文章').click()
  await expect(page.locator('.series-link')).toHaveAttribute('href', path)
  await expect(page.locator('#main-nav a[href="/series"]')).toBeVisible()
  await page.locator('.series-link').click()
  await expect(page.locator('h1')).toHaveText(name)
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://blog.example' + path)
  const publicSite = await (await request.get('/api/portfolio')).json()
  expect(publicSite.series).toEqual([{ id, name, summary: '从基础概念到实际项目', total: 1, latest: expect.any(String) }])
  const map = await (await request.get('/sitemap.xml')).text()
  expect(map).toContain('https://blog.example/series</loc>')
  expect(map).toContain('https://blog.example' + path + '</loc>')
  await page.getByRole('link', { name: '从第一篇读起' }).click()
  await expect(page.getByRole('link', { name: '返回专栏' })).toHaveAttribute('href', path)
  await expect(page.getByRole('link', { name: /Needle · 全部开发记录/ })).toBeVisible()
  await page.goto('/admin')
  await page.getByLabel('按专栏筛选').selectOption(id)
  await expect(page.locator('.managed-post')).toHaveCount(1)
  await expect(page.locator('.managed-post')).toContainText(name)
})

test('an author can arrange existing posts and readers follow that order on small screens', async ({ page, request }) => {
  const auth = await headers(page)
  const names = ['专栏测试 · 编码', '专栏测试 · 目录', '专栏测试 · 排序']
  for (const [index, title] of names.entries()) {
    const article = { id: 'toc-' + index, title, body: '正文 ' + index, summary: '概述 ' + index }
    await expect(await page.request.put('/api/admin/articles', { headers: auth, data: { article, publish: true } })).toBeOK()
  }
  await page.getByRole('link', { name: '专栏管理' }).click()
  const id = await create(page, '测试专栏 · 目录')
  await button(page, '编辑').click()
  await page.getByLabel('专栏名称').fill('测试专栏 · 系统设计')
  await button(page, '保存修改').click()
  await expect(page.locator('article h2')).toHaveText('测试专栏 · 系统设计')
  await page.setViewportSize({ width: 360, height: 730 })
  await button(page, '编排目录').click()
  const dialog = page.getByRole('dialog', { name: '编排目录' })
  await dialog.getByLabel('搜索可加入的文章').fill('专栏测试')
  for (const title of names) await button(page, '加入 ' + title).click()
  await button(page, '上移 ' + names[1]).click()
  await expect(dialog.locator('li .title')).toHaveText([names[1]!, names[0]!, names[2]!])
  await checkWidth(page)
  await button(page, '保存目录').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('article')).toContainText('公开 3 篇')
  await page.reload()
  await button(page, '编排目录').click()
  await expect(dialog.locator('li .title')).toHaveText([names[1]!, names[0]!, names[2]!])
  await button(page, '取消').click()
  await page.getByRole('link', { name: '写文章' }).click()
  await expect(page.getByLabel('所属专栏')).toHaveValue(id)
  await page.goto('/')
  await button(page, '打开导航').click()
  await page.getByRole('link', { name: '专栏', exact: true }).click()
  await page.getByRole('link', { name: /系统设计/ }).click()
  await expect(page.locator('ol h3')).toHaveText([names[1]!, names[0]!, names[2]!])
  await checkWidth(page)
  await page.getByRole('link', { name: '从第一篇读起' }).click()
  const nav = page.getByRole('navigation', { name: '专栏阅读' })
  await expect(nav.locator('a')).toHaveCount(1)
  await nav.getByRole('link', { name: /下一篇.*编码/ }).click()
  await expect(page.locator('.series-link')).toContainText('第 2 / 3 篇')
  await expect(nav.locator('a')).toHaveText([/上一篇.*目录/, /下一篇.*排序/])
  await nav.getByRole('link', { name: /下一篇/ }).click()
  await expect(nav.locator('a')).toHaveCount(1)
  await expect(nav.locator('a')).toContainText('上一篇')
  await checkWidth(page)
  await page.locator('.search-button').click()
  await page.getByRole('combobox').fill('系统设计')
  await page.getByRole('option', { name: /系统设计.*专栏/ }).click()
  await expect(page).toHaveURL(/\/series\//)
  const html = await (await request.get('/series/' + id)).text()
  expect(html).toContain(names[1])
  await page.goto('/admin/series')
  await button(page, '编排目录').click()
  await button(page, '移出 ' + names[0]).click()
  await dialog.getByText('添加已有文章').click()
  await button(page, '加入 ' + names[0]).click()
  await expect(dialog.locator('li .title')).toHaveText([names[1]!, names[2]!, names[0]!])
  await button(page, '移出 ' + names[0]).click()
  await button(page, '保存目录').click()
  await expect(page.locator('article')).toContainText('公开 2 篇')
  await button(page, '删除专栏').click()
  await page.getByRole('dialog').getByRole('button', { name: '删除专栏' }).click()
  await expect(page.getByText('还没有专栏')).toBeVisible()
  expect((await request.get('/series/' + id)).status()).toBe(404)
  for (const i of [0, 1, 2]) {
    const post = await (await request.get('/api/articles/toc-' + i)).json()
    expect(post.title).toBe(names[i])
    expect(post.seriesId).toBeUndefined()
  }
})

test('series management requires author authentication and a current catalog', async ({ page, request }) => {
  const auth = await headers(page)
  const data = { name: '测试专栏 · 编辑', summary: '' }
  expect((await request.get('/api/admin/series')).status()).toBe(401)
  const guest = { 'X-CSRF-TOKEN': (await (await request.get('/api/session')).json()).csrfToken }
  expect((await request.put('/api/admin/series', { headers: guest, data })).status()).toBe(401)
  expect((await page.request.put('/api/admin/series', { data })).status()).toBe(403)
  expect((await page.request.put('/api/admin/series', { headers: auth, data: { ...data, name: '  ' } })).status()).toBe(400)
  const row = await (await page.request.put('/api/admin/series', { headers: auth, data })).json()
  const path = '/api/admin/series/' + row.id
  expect((await page.request.put('/api/admin/series', { headers: auth, data: { ...data, id: row.id } })).status()).toBe(400)
  expect((await request.get(path + '/preview?article=new')).status()).toBe(401)
  expect((await page.request.put('/api/admin/series', { headers: auth, data })).status()).toBe(409)
  const edit = () => page.request.put('/api/admin/series', { headers: auth, data: { ...row, name: data.name + '二' } })
  await expect(await edit()).toBeOK()
  expect((await edit()).status()).toBe(409)
  expect((await page.request.delete(path + '?revision=0', { headers: auth })).status()).toBe(409)
  const order = (ids: string[]) => page.request.put(path + '/chapters', { headers: auth, data: { before: [], ids } })
  expect((await order(['missing'])).status()).toBe(409)
  expect((await order(['missing', 'missing'])).status()).toBe(400)
  const response = await page.goto('/admin/series')
  expect(response?.status()).toBe(200)
  const editor = page.getByRole('heading', { name: data.name + '二' })
  await expect(editor).toBeVisible()
})

test('Markdown import and revision comparisons keep draft changes out of the live catalog', async ({ page, request }) => {
  await page.goto('/admin/series')
  const name = '测试专栏 · 导入'
  const id = await create(page, name)
  await page.getByRole('link', { name: '写文章' }).click()
  await button(page, '导入 Markdown').click()
  const upload = page.getByRole('dialog', { name: '导入 Markdown' })
  await upload.locator('input[type=file]').setInputFiles({
    name: 'index.md', mimeType: 'text/markdown', buffer: Buffer.from('# 专栏测试 · 导入旧稿\n\n正文'),
  })
  await expect(upload.getByLabel('所属专栏')).toHaveValue(id)
  await button(page, '创建草稿').click()
  await expect(page).toHaveURL(/\/admin\/write\/(?!new)/)
  await expect(page.getByLabel('所属专栏')).toHaveValue(id)
  const draftUrl = page.url()
  await button(page, '发布文章').click()
  await expect(page.locator('.series-link')).toContainText(name)
  await page.goto(draftUrl)
  await page.getByLabel('所属专栏').selectOption('')
  await button(page, '保存草稿').click()
  await expect(page.getByText('草稿已保存')).toBeVisible()
  const live = await request.get('/api/series/' + id)
  expect((await live.json()).chapters).toHaveLength(1)
  await button(page, '历史版本').click()
  const history = page.getByRole('dialog', { name: '历史版本', exact: true })
  await expect(history.locator('.note')).toContainText(name)
  await history.getByText('对比修改').click()
  await expect(history.locator('dt')).toHaveText(['所属专栏'])
  await expect(history.locator('dd.minus')).toContainText(name)
  await history.getByText('恢复为草稿').click()
  await page.getByRole('dialog', { name: '恢复为草稿？' }).getByText('恢复为草稿', { exact: true }).click()
  await expect(page.getByLabel('所属专栏')).toHaveValue(id)
})

const experiments = Array.from({ length: 12 }, (_, i) => '## 实验 ' + (i + 1) + '\n\n' + '记录实验的步骤和结果。\n\n'.repeat(6)).join('')

async function readingSeries(page: Page, body = experiments) {
  const auth = await headers(page)
  const result = await page.request.put('/api/admin/series', {
    headers: auth, data: { name: '测试专栏 · 续读', summary: '按目录顺序阅读' },
  })
  await expect(result).toBeOK()
  const { id } = await result.json()
  const ids = ['read-start', 'read-middle', 'read-end']
  for (const [index, postId] of ids.entries()) {
    const article = { id: postId, seriesId: id, title: '专栏测试 · 实验 ' + (index + 1), body }
    await expect(await page.request.put('/api/admin/articles', { headers: auth, data: { article, publish: true } })).toBeOK()
  }
  return { path: '/series/' + id, auth, ids }
}

test('a phone reader can resume a chapter in one step and continue to the next after finishing', async ({ page }) => {
  const { path } = await readingSeries(page)
  await page.setViewportSize({ width: 390, height: 760 })
  await page.goto(path)
  await expect(page.locator('.search-button')).toBeEnabled()
  await page.getByRole('link', { name: '从第一篇读起' }).click()
  await button(page, '增大字号').click()
  await checkWidth(page)
  const section = page.locator('#section-6')
  const offset = () => section.evaluate(el => el.getBoundingClientRect().top)
  await section.evaluate(el => el.scrollIntoView())
  const progress = page.getByRole('progressbar')
  await expect(progress).toHaveAttribute('aria-valuenow', /^[3-6]\d$/)
  const before = await offset()
  const percent = await progress.getAttribute('aria-valuenow')
  await page.goBack()
  const resume = page.getByRole('link', { name: '继续阅读 · 第 1 篇' })
  await expect(resume).toHaveAttribute('href', '/articles/read-start')
  await expect(page.locator('ol li').first()).toContainText('读到 ' + percent + '%')
  await page.reload()
  await resume.click()
  await expect(page).toHaveURL(/\/articles\/read-start$/)
  await expect(progress).toHaveAttribute('aria-valuenow', percent!)
  await expect.poll(async () => Math.abs(await offset() - before)).toBeLessThanOrEqual(1)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(progress).toHaveAttribute('aria-valuenow', '100')
  await page.getByRole('link', { name: '专栏目录' }).click()
  await expect(page.getByText('已读 1 / 3 篇')).toBeVisible()
  await expect(page.getByRole('link', { name: '继续阅读 · 第 2 篇' })).toHaveAttribute('href', '/articles/read-middle')
  await checkWidth(page)
  await button(page, '清除进度').click()
  await button(page, '取消').click()
  await expect(page.getByText('已读 1 / 3 篇')).toBeVisible()
  await button(page, '清除进度').click()
  await button(page, '清除阅读进度').click()
  await page.reload()
  await expect(page.locator('.search-button')).toBeEnabled()
  await expect(page.getByRole('link', { name: '从第一篇读起' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('personal-blog:font'))).toBe('2')
})

test('a second tab updates the current public catalog and a normal chapter link still opens at the top', async ({ page, context }) => {
  const { path, auth, ids } = await readingSeries(page)
  await page.goto(path)
  await expect(page.locator('.search-button')).toBeEnabled()
  const article = await context.newPage()
  await article.goto('/articles/read-middle#section-5')
  await expect(article.locator('#section-5')).toBeInViewport()
  await button(article, '回到顶部').click()
  await expect(article.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  const resume = page.getByRole('link', { name: /继续阅读 · 第/ })
  await expect(resume).toHaveText('继续阅读 · 第 2 篇')
  await article.close()
  async function reorder(before: string[], after: string[]) {
    await expect(await page.request.put('/api/admin' + path + '/chapters', {
      headers: auth, data: { before, ids: after },
    })).toBeOK()
    await page.reload()
    await expect(page.locator('.search-button')).toBeEnabled()
  }
  const changed = [ids[1]!, ids[0]!, ids[2]!]
  await reorder(ids, changed)
  await expect(resume).toHaveText('继续阅读 · 第 1 篇')
  await expect(resume).toHaveAttribute('href', '/articles/read-middle')
  await page.locator('ol li a').first().click()
  await expect(page.getByRole('button', { name: /继续上次阅读/ })).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  await page.getByRole('link', { name: '返回专栏' }).click()
  await expect(page).toHaveURL(path)
  await reorder(changed, changed.slice(1))
  await expect(page.locator('ol li')).toHaveCount(2)
  await expect(page.locator('a[href="/articles/read-middle"]')).toHaveCount(0)
  await expect(page.getByRole('link', { name: '从第一篇读起' })).toBeVisible()
})

test('following the footer advances a one-screen article, but a quick visit does not', async ({ page }) => {
  const { path } = await readingSeries(page, '一篇很短的文章。')
  await page.setViewportSize({ width: 1440, height: 1080 })
  await page.goto(path)
  await expect(page.locator('.search-button')).toBeEnabled()
  await page.getByRole('link', { name: '从第一篇读起' }).click()
  const next = page.getByRole('link', { name: /下一篇/ })
  await expect(next).toBeInViewport()
  await next.click()
  await expect(page.locator('.series-link')).toContainText('第 2 / 3 篇')
  await page.locator('.series-link').click()
  await expect(page.getByText('已读 1 / 3 篇')).toBeVisible()
  await expect(page.getByRole('link', { name: '继续阅读 · 第 2 篇' })).toHaveAttribute('href', '/articles/read-middle')
})

test('an existing bookmark waits for the final image height without overriding a new scroll', async ({ page }) => {
  const { path } = await readingSeries(page, experiments + '\n\n![实验配图](/stamp.svg?article)')
  await page.goto(path)
  for (const moved of [false, true]) {
    await page.evaluate(() => localStorage.setItem('personal-blog:reading:read-start', '47.25'))
    await page.reload()
    const loading = Promise.withResolvers<void>()
    await page.route('**/stamp.svg?article', async route => {
      await loading.promise
      await route.continue()
    }, { times: 1 })
    await page.getByRole('link', { name: '继续阅读 · 第 1 篇' }).click()
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '47')
    if (moved) await page.evaluate(() => window.scrollBy(0, 240))
    const top = await page.evaluate(() => scrollY)
    loading.resolve()
    await page.getByRole('img', { name: '实验配图' }).evaluate((img: HTMLImageElement) => img.decode())
    const error = () => page.locator('.reading article').evaluate((el, target) => {
      const distance = el.getBoundingClientRect().bottom + scrollY - innerHeight + 24
      return Math.abs(scrollY - (target ?? distance * 0.4725))
    }, moved ? top : null)
    await expect.poll(error).toBeLessThanOrEqual(1)
    await page.goto(path)
  }
})
