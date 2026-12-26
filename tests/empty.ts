import { expect, test } from '@playwright/test'
import { checkWidth, signIn } from './studio'

test('an empty blog serves site details without a sample identity or author links', async ({ page, request }) => {
  const data = await (await request.get('/api/portfolio')).json()
  expect(data).toMatchObject({ profile: null, featuredId: null, projects: [], series: [] })
  expect(data).not.toHaveProperty('sampleProfile')
  expect(await (await request.get('/api/feed/tags')).json()).toEqual([])
  const rss = await request.get('/rss.xml')
  expect(rss.headers()['x-robots-tag']).toBe('noindex, nofollow')
  expect(await rss.text()).toContain('<link>' + new URL('/', rss.url()).href + '</link>')
  expect(await rss.text()).not.toContain('<item>')
  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.headers()['x-robots-tag']).toBe('noindex, nofollow')
  expect((await sitemap.text()).match(/<loc>/g)).toHaveLength(5)
  expect(await (await request.get('/robots.txt')).text()).not.toContain('Sitemap:')
  for (const path of ['/', '/about', '/articles', '/projects', '/archive', '/series']) {
    const response = await page.goto(path)
    expect(response?.status()).toBe(200)
    expect(await response!.text()).not.toMatch(/林舟|示例资料|示例大学|hello@example|Needle|写作台|href="\/admin/)
    await expect(page.locator('#main-nav a[href="/series"]')).toHaveCount(0)
    await expect(page.locator('.search-button')).toBeEnabled()
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', page.url())
    await expect(page.locator('.sample, .contacts, .panels, .history, .tools, .topics, .feed-heading form, a[href^="/admin"]')).toHaveCount(0)
    await expect(page.locator('main img, meta[property="og:image"]')).toHaveCount(0)
    if (path === '/' || path === '/about') {
      await expect(page.locator('h1')).toHaveText(data.site.name)
      await expect(page.locator('.summary')).toHaveText(data.site.description)
      await expect(page.locator('#main-nav')).toContainText('关于本站')
    } else {
      await expect(page.locator('.empty-collection a')).toHaveAttribute('href', '/')
      await expect(page.locator('main')).not.toContainText('0 篇')
    }
    await checkWidth(page)
    await page.setViewportSize({ width: 320, height: 650 })
    await checkWidth(page)
    await page.setViewportSize({ width: 1366, height: 820 })
  }
  await page.locator('.search-button').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('暂时没有可以搜索的文章或项目')
  await page.getByRole('combobox').fill('空站')
  await expect(dialog).toContainText('没有匹配的内容')
  await expect(dialog).not.toContainText(/Java|Needle/)
  await page.goto('/articles?tag=空站')
  await expect(page.getByRole('link', { name: '查看全部文章' })).toHaveAttribute('href', '/articles')
})

test('disabled statistics do not send or store views and the dashboard remains usable', async ({ page, request }) => {
  const sent: string[] = []
  page.on('request', r => { if (r.url().endsWith('/api/views')) sent.push(r.url()) })
  await page.goto('/about')
  await expect(page.locator('.search-button')).toBeEnabled()
  await signIn(page)
  expect(sent).toHaveLength(0)
  expect(await page.evaluate(() => localStorage.getItem('personal-blog:visitor'))).toBeNull()
  const ignored = await request.post('/api/views', { data: { path: '/', visitor: 'a'.repeat(32) } })
  expect(ignored.headers()['x-visitor-day']).toBeUndefined()
  await page.getByRole('link', { name: '数据概览' }).click()
  await expect(page.locator('.metrics dd')).toHaveText(['0', '0', '0', '0'])
  await expect(page.locator('.profile .uv dd')).toHaveText('—')
  await expect(page.locator('.legend .uv')).toContainText('日均 —')
  await expect(page.getByText('统计未开启')).toBeVisible()
  await page.getByRole('button', { name: '查看开启方式' }).click()
  await expect(page.getByRole('dialog')).toContainText('BLOG_STATS_ENABLED')
})

test('only public sections appear as the first project, article and profile are saved', async ({ page, browser, baseURL }) => {
  await signIn(page)
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  async function put(path: string, data: object) {
    const response = await page.request.put('/api/admin/' + path, { headers: { 'X-CSRF-TOKEN': csrfToken }, data })
    await expect(response).toBeOK()
    return response.json()
  }

  const guest = await browser.newPage({ baseURL })
  const upload = await page.request.post('/api/admin/images', {
    headers: { 'X-CSRF-TOKEN': csrfToken },
    multipart: { file: { name: 'cover.gif', mimeType: 'image/gif', buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64') } },
  })
  const { url: cover } = await upload.json()
  const project = { id: 'notebook', name: '纸上笔记', stack: ['Go', 'SQLite'], hidden: false, cover }
  const { revision } = await (await page.request.get('/api/admin/portfolio')).json()
  const created = await put('projects', { revision, project, featured: false })
  await guest.goto('/')
  await expect(guest.locator('.panels section')).toHaveCount(1)
  await expect(guest.locator('.spotlight')).toContainText(project.name)
  await expect(guest.locator('.spotlight img')).toHaveAttribute('src', cover)
  await guest.locator('.spotlight').click()
  await expect(guest.locator('.stack')).toContainText('Go · SQLite')
  await expect(guest.locator('#log')).toHaveCount(0)

  const record = { id: 'index', project: project.id, title: '读懂 Map<K, V> & "索引"', body: '先看 **索引**，再看 `Map`。' }
  await put('articles', { article: record, publish: true })
  await guest.goto('/articles/index')
  await expect(guest.locator('meta[property="og:image"]')).toHaveAttribute('content', new URL(cover, guest.url()).href)
  await expect(guest.locator('meta[name="twitter:image"]')).toHaveAttribute('content', new URL(cover, guest.url()).href)
  await expect(guest.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image')
  await expect(guest.locator('meta[property="og:title"]')).toHaveAttribute('content', record.title)
  await expect(guest.locator('meta[name=description]')).toHaveAttribute('content', '先看 索引，再看 Map。')

  async function visibility(revision: number, hidden: boolean) {
    const updated = await put('projects', { revision, featured: false, project: { ...project, hidden }, publishedCount: 1 })
    await guest.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(guest.locator('h1')).toHaveText(hidden ? '找不到这一页' : record.title)
    return updated.revision
  }
  const publicCover = await guest.request.get(cover)
  expect(publicCover.status()).toBe(200)
  expect(publicCover.headers()['cache-control']).toContain('no-store')
  const hidden = await visibility(created.revision, true)
  expect((await guest.request.get(cover)).status()).toBe(404)
  expect((await page.request.get(cover)).headers()['cache-control']).toContain('no-store')
  expect((await guest.request.get('/projects/notebook')).status()).toBe(404)
  await expect(guest.locator('meta[property="og:image"]')).toHaveCount(0)
  const visible = await visibility(hidden, false)
  expect((await guest.request.get(cover)).status()).toBe(200)
  expect((await guest.request.get('/projects/notebook')).status()).toBe(200)
  await visibility(visible, true)
  const article = { id: 'notes', title: '第一篇手记', body: '独立文章' }
  await put('articles', { article, publish: true })
  await guest.goto('/')
  await expect(guest.locator('.panels section')).toHaveCount(1)
  await expect(guest.locator('.entry')).toContainText(article.title)
  await expect(guest.locator('main')).not.toContainText(project.name)
  await guest.locator('.entry').click()
  await expect(guest.locator('article h1')).toHaveText(article.title)
  await expect(guest.locator('meta[name=description]')).toHaveAttribute('content', article.body)
  await expect(guest.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow')
  await expect(guest.locator('.reading footer')).toHaveCount(0)

  for (const id of ['a', 'b', 'c']) {
    await put('articles', { article: { ...article, id: 'note-' + id, title: '随笔 ' + id }, publish: true })
  }
  await guest.setViewportSize({ width: 390, height: 844 })
  await guest.goto('/')
  await expect(guest.locator('.entry:visible')).toHaveCount(4)
  await expect(guest.locator('.projects')).toHaveCount(0)

  await page.goto('/admin/profile')
  const name = page.getByLabel('姓名或昵称')
  const preview = page.locator('aside .sample')
  const save = page.getByRole('button', { name: '保存资料' })
  await expect(name).toHaveValue('')
  await name.fill('苏沐')
  await expect(preview.locator('.links')).toHaveCount(0)
  await save.click()
  await expect(page.getByText(/资料已保存/)).toBeVisible()
  // 访客在另一个浏览器中保持首页打开，经站内跳转读取新资料。
  await expect(guest.locator('main')).not.toContainText('苏沐')
  await expect(guest.locator('.summary, .skills, .role, .contacts')).toHaveCount(0)
  await guest.locator('.topbar a[href="/about"]:visible').click()
  await expect(guest.locator('h1')).toHaveText('苏沐')
  await expect(guest.locator('.links, .history, .work')).toHaveCount(0)
  await page.getByLabel('核心技能').fill('Go')
  await expect(preview.locator('.links span')).toHaveText(['查看简历'])
  await save.click()
  await expect(page.getByText(/资料已保存/)).toBeVisible()
  await guest.reload()
  await guest.getByRole('button', { name: '查看简历' }).click()
  await expect(guest.locator('#cv')).toContainText('Go')
  await expect(guest.locator('#cv')).not.toContainText(/代表项目|示例资料|工作经历/)
  await guest.close()
})
