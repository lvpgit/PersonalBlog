import { randomUUID } from 'node:crypto'
import { test, expect, type Page } from '@playwright/test'
import { checkWidth, removeTestArticle, signIn } from './studio'

const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64')
const details = (page: Page) => page.getByRole('dialog', { name: '图片详情' })

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error })
  await signIn(page)
})

async function upload(page: Page) {
  const name = '示例图-' + randomUUID().slice(0, 8) + '.gif'
  await page.getByRole('link', { name: '图片库', exact: true }).click()
  await expect(page.getByRole('button', { name: '上传图片', exact: true })).toBeEnabled()
  await page.getByLabel('上传到图片库').setInputFiles({ name, mimeType: 'image/gif', buffer: gif })
  await expect(page.getByText('图片已上传，当前仅自己可见。')).toBeVisible()
  const files = await (await page.request.get('/api/admin/images')).json()
  return files.find((file: { name: string }) => file.name === name) as { url: string, name: string }
}

async function pick(page: Page, name: string) {
  const picker = page.getByRole('dialog', { name: '从图库选择' })
  await picker.getByLabel('搜索图片').fill(name)
  await picker.getByRole('button').filter({ hasText: name }).click()
  await details(page).getByRole('button', { name: '使用此图' }).click()
  await expect(details(page)).not.toBeVisible()
}

async function headers(page: Page) {
  return { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
}

test('only the author can browse uploads, view thumbnails and copy private image paths', async ({ page, request, context, baseURL }) => {
  const { name, url } = await upload(page)
  const tile = page.getByRole('button').filter({ hasText: name })
  const preview = (await tile.locator('img').getAttribute('src'))!
  await expect(tile).toContainText('未引用')
  expect((await request.get('/api/admin/images')).status()).toBe(401)
  expect((await request.get(preview)).status()).toBe(401)
  expect((await request.get(url)).status()).toBe(404)
  await expect(await page.request.get(preview)).toBeOK()
  await page.getByLabel('搜索图片').fill('不存在-' + name)
  await page.getByText('清除筛选').click()
  await tile.click()
  const box = details(page)
  await expect(box).toContainText('1 × 1')
  await expect(box).toContainText('目前仅自己可见')
  const copy = box.getByRole('button', { name: '复制 Markdown' })
  await context.grantPermissions(['clipboard-write'], { origin: baseURL })
  await copy.click()
  await expect(box.getByRole('status')).toHaveText('已复制 Markdown')
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }) })
  await copy.click()
  await expect(box.getByRole('textbox', { name: '手动复制' })).toHaveValue('![图片说明](' + url + ')')
  await page.keyboard.press('Escape')
  await expect(box).not.toBeVisible()
  const resume = await page.request.post('/api/admin/resumes', {
    headers: await headers(page), multipart: { file: { name: '附件.pdf', mimeType: 'application/pdf', buffer: await page.pdf() } },
  })
  await expect(resume).toBeOK()
  expect(await (await page.request.get('/api/admin/images')).json()).not.toContainEqual(expect.objectContaining(await resume.json()))
})

test('reusing an image keeps the editor selection, public access follows the current publication only', async ({ page, request }) => {
  const { name, url } = await upload(page)
  const title = '图片引用记录_' + randomUUID().slice(0, 8)
  await page.goto('/admin/write/new')
  const body = page.getByLabel('正文', { exact: true })
  await body.fill('前文\n架构说明\n后文')
  await body.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(3, 7))
  const gallery = page.getByRole('button', { name: '打开图片库' })
  await gallery.click()
  await expect(page.getByRole('dialog', { name: '从图库选择' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(body).toBeFocused()
  expect(await body.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd])).toEqual([3, 7])
  await gallery.click()
  await pick(page, name)
  await expect(body).toHaveValue('前文\n![架构说明](' + url + ')\n后文')
  await expect(body).toBeFocused()
  await body.press('Control+z')
  await expect(body).toHaveValue('前文\n架构说明\n后文')
  await body.press('Control+y')
  await expect(body).toHaveValue('前文\n![架构说明](' + url + ')\n后文')
  await page.getByLabel('文章标题').fill(title)
  await page.getByRole('button', { name: '保存草稿' }).click()
  await expect(page).toHaveURL(/\/admin\/write\/[0-9a-f-]{36}$/)
  const editor = page.url()
  const id = editor.split('/').pop()!
  expect((await request.get(url)).status()).toBe(404)
  await body.fill('暂时移除草稿配图')
  await page.getByRole('button', { name: '保存草稿' }).click()
  await expect(page.getByText('草稿已保存')).toBeVisible()
  await page.goto('/admin/images')
  await page.getByRole('button').filter({ hasText: name }).click()
  await details(page).getByRole('link', { name: /草稿 1/ }).click()
  const old = page.getByRole('dialog', { name: '历史版本', exact: true })
  await expect(old.locator('article img')).toHaveAttribute('src', url)
  expect((await request.get(url)).status()).toBe(404)
  await old.getByRole('button', { name: '恢复为草稿' }).click()
  await page.getByRole('dialog', { name: '恢复为草稿？' }).getByRole('button', { name: '恢复为草稿' }).click()
  await expect(body).toHaveValue(new RegExp(url))
  await page.getByRole('button', { name: '发布文章' }).click()
  await expect(page.locator('article h1')).toHaveText(title)
  await expect(await request.get(url)).toBeOK()
  await page.goto('/admin/images')
  await expect(page.getByRole('button').filter({ hasText: name })).toContainText('公开 1 处 · 共 2 处')
  await page.goto(editor)
  await body.fill('新版移除了配图')
  await page.getByRole('button', { name: '更新发布' }).click()
  await expect(page.locator('article')).toContainText('新版移除了配图')
  expect((await request.get(url)).status()).toBe(404)
  await page.goto('/admin/images')
  await page.getByLabel('搜索图片').fill(title)
  await page.getByRole('group', { name: '按图片引用筛选' }).getByRole('button', { name: /仅私有引用/ }).click()
  await page.getByRole('button').filter({ hasText: name }).click()
  await details(page).getByRole('link', { name: /第 1 版/ }).click()
  await expect(page.getByRole('dialog', { name: '历史版本', exact: true }).locator('article img')).toHaveAttribute('src', url)
  const path = '/api/admin/articles/' + id
  const entry = await (await page.request.get(path)).json()
  await expect(await page.request.post(path + '/actions', {
    headers: await headers(page), data: { action: 'DELETE', version: entry.changedAt },
  })).toBeOK()
  await page.goto('/admin/images')
  await page.getByLabel('搜索图片').fill(name)
  await page.getByRole('button').filter({ hasText: name }).click()
  await details(page).getByRole('link', { name: /回收站 · 第 1 版/ }).click()
  await expect(page.getByRole('button', { name: /^回收站/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.managed-post')).toHaveCount(1)
  await expect(page.locator('.managed-post')).toContainText(title)
  expect((await request.get(url)).status()).toBe(404)
  await removeTestArticle(page, id, await headers(page))
})

test('phone picker reuses the same file in profile, site and project without saving the parent forms', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.getByRole('button', { name: '打开写作台导航' }).click()
  const { name, url } = await upload(page)
  await checkWidth(page)
  await page.goto('/admin/profile')
  await page.getByRole('button', { name: '从图库选择头像' }).click()
  await pick(page, name)
  await expect(page.getByRole('img', { name: '当前头像' })).toHaveAttribute('src', url)
  await page.getByRole('button', { name: '移除头像' }).click()
  await page.goto('/admin/settings')
  await page.getByRole('button', { name: '从图库选择标志' }).click()
  await pick(page, name)
  await expect(page.getByRole('img', { name: '当前站点标志' })).toHaveAttribute('src', url)
  await page.getByRole('button', { name: '恢复默认' }).click()
  await page.goto('/admin/projects?edit=needle')
  const project = page.getByRole('dialog', { name: '编辑项目' })
  await project.getByText('项目详情与图片').click()
  for (const label of ['项目封面', '架构图']) {
    await project.getByRole('button', { name: '从图库选择' + label }).click()
    await pick(page, name)
    await expect(project.getByRole('img', { name: '当前' + label })).toHaveAttribute('src', url)
  }
  await checkWidth(page)
  await project.getByRole('button', { name: '取消' }).click()
  await expect(page).toHaveURL(/\/admin\/projects$/)
  expect((await request.get(url)).status()).toBe(404)
  const images = await (await page.request.get('/api/admin/images')).json()
  expect(images.filter((file: { url: string }) => file.url === url)).toEqual([expect.objectContaining({ name, usages: [] })])
})

test('gallery paging follows the current scope and order, including when choosing a file for the editor', async ({ page }) => {
  const auth = await headers(page)
  const prefix = '图库筛选-' + randomUUID().slice(0, 8)
  const names = ['首图', '插图', '备用'].map(label => prefix + '-' + label + '.gif')
  const urls: string[] = []
  for (const name of names) {
    const file = { name, mimeType: 'image/gif', buffer: gif }
    const result = await page.request.post('/api/admin/images', { headers: auth, multipart: { file } })
    await expect(result).toBeOK()
    urls.push((await result.json()).url)
  }
  const article = { id: 'media-scope', title: '引用两张配图', body: '![首图](' + urls[0] + ')\n![插图](' + urls[1] + ')' }
  const post = await page.request.put('/api/admin/articles', { headers: auth, data: { article, publish: true } })
  await expect(post).toBeOK()
  const { changedAt } = await post.json()
  try {
    await page.goto('/admin/images')
    await page.getByLabel('搜索图片').fill(prefix)
    const tiles = page.locator('.tile')
    await expect(tiles).toHaveCount(3)
    await page.getByLabel('图片排序').selectOption('引用最多')
    await expect(tiles.last()).toContainText(names[2]!)
    const scope = page.getByLabel('按图片用途筛选')
    await scope.selectOption('项目图片')
    await expect(page.getByText('没有匹配的图片')).toBeVisible()
    await scope.selectOption('文章配图')
    await page.getByLabel('图片排序').selectOption('最早上传')
    await expect(tiles).toHaveCount(2)
    const order = await tiles.locator('strong').allTextContents()
    await tiles.first().click()
    const box = details(page)
    await expect(box.getByRole('button', { name: '上一张图片' })).toBeDisabled()
    await expect(box.getByRole('link', { name: /引用两张配图/ })).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(box.locator('h3')).toHaveText(order[1]!)
    await expect(box.getByRole('button', { name: '下一张图片' })).toBeDisabled()
    await box.getByRole('button', { name: '上一张图片' }).click()
    await expect(box.locator('h3')).toHaveText(order[0]!)
    await page.keyboard.press('Escape')
    await expect(tiles.first()).toBeFocused()
    await expect(scope).toHaveValue('文章配图')

    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/admin/write/new')
    await page.getByRole('button', { name: '更多格式' }).click()
    await page.getByRole('button', { name: '打开图片库' }).click()
    await page.getByLabel('搜索图片').fill(prefix)
    await scope.selectOption('文章配图')
    await expect(tiles).toHaveCount(2)
    await tiles.first().click()
    await box.getByRole('button', { name: '下一张图片' }).click()
    await checkWidth(page)
    const selected = await box.getByRole('img', { name: new RegExp(prefix) }).getAttribute('src')
    await box.getByRole('button', { name: '使用此图' }).click()
    await expect(page.getByLabel('正文', { exact: true })).toHaveValue(new RegExp(selected!))
  } finally {
    await removeTestArticle(page, article.id, auth, changedAt)
  }
})

test('阅读时按屏宽取图，滚动后加载下一张，放大仍能查看原图', async ({ page, browser, baseURL }) => {
  const auth = await headers(page)
  const guest = await browser.newPage({ baseURL, viewport: { width: 1600, height: 900 } })
  const id = 'lazy-images'
  let version: number | undefined
  try {
    await guest.goto('/articles')
    await expect(guest.locator('.search-button')).toBeEnabled()
    const buffer = await guest.screenshot({ type: 'jpeg', quality: 94 })
    async function uploadScreenshot(name: string): Promise<string> {
      const file = { name, mimeType: 'image/jpeg', buffer }
      const result = await page.request.post('/api/admin/images', { headers: auth, multipart: { file } })
      await expect(result).toBeOK()
      return (await result.json()).url
    }
    const start = await uploadScreenshot('开篇.jpg')
    const end = await uploadScreenshot('文末.jpg')
    const gap = '分段阅读。\n\n'.repeat(88)
    const body = '![开篇](' + start + ')\n\n' + gap + '## 章节定位\n\n' + gap + '![文末](' + end + ')\n\n' + gap
    const article = { id, title: '按需加载配图', body }
    const post = await page.request.put('/api/admin/articles', { headers: auth, data: { article, publish: true } })
    await expect(post).toBeOK()
    version = (await post.json()).changedAt

    const requests: string[] = []
    guest.on('request', request => {
      const url = new URL(request.url())
      if (url.pathname === start || url.pathname === end) requests.push(url.pathname + url.search)
    })
    await guest.setViewportSize({ width: 390, height: 844 })
    await guest.goto('/articles/' + id)
    await expect(guest.locator('.search-button')).toBeEnabled()
    const pictures = guest.locator('.prose img')
    await expect(pictures.last()).toHaveAttribute('width', '1600')
    await expect(pictures.last()).toHaveAttribute('height', '900')
    const loaded = (image: HTMLImageElement) => image.decode().then(() => image.currentSrc)
    expect(await pictures.first().evaluate(loaded)).toContain(start + '?w=800')
    expect(requests).toEqual([start + '?w=800'])
    await checkWidth(guest)
    await pictures.first().click()
    const viewer = guest.getByRole('dialog', { name: '查看大图' }).locator('img')
    expect(await viewer.evaluate(loaded)).toBe(new URL(start, baseURL).href)
    expect(await viewer.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1600)
    await guest.keyboard.press('Escape')
    await guest.evaluate(() => { location.hash = 'section-1' })
    await expect(guest.locator('#section-1')).toBeInViewport()
    await expect.poll(() => guest.locator('article').evaluate(node => node.style.overflowAnchor)).toBe('')
    expect(requests.some(path => path.startsWith(end))).toBe(false)
    await pictures.last().scrollIntoViewIfNeeded()
    expect(await pictures.last().evaluate(loaded)).toContain(end + '?w=800')
    await guest.setViewportSize({ width: 1440, height: 900 })
    await expect.poll(() => pictures.last().evaluate(loaded)).toContain(end + '?w=1280')
    await checkWidth(guest)
  } finally {
    await guest.close()
    if (version !== undefined) await removeTestArticle(page, id, auth, version)
  }
})
