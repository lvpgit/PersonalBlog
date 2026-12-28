import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { zipSync } from 'fflate'
import { checkWidth, removeTestArticle, signIn, testGif } from './studio'

const uploads = new Set<string>()
const dialog = (page: Page) => page.getByRole('dialog', { name: '导入 Markdown' })

test.beforeEach(async ({ page }) => {
  uploads.clear()
  page.on('pageerror', e => { throw e })
  page.on('request', request => {
    if (request.method() === 'PUT' && request.url().endsWith('/api/admin/articles')) {
      uploads.add(request.postDataJSON().article.id)
    }
  })
  await signIn(page)
})

test.afterEach(async ({ page }) => {
  if (!uploads.size) return
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  for (const id of uploads) {
    const path = '/api/admin/articles/' + id
    const entry = await page.request.get(path)
    if (!entry.ok()) continue
    await removeTestArticle(page, id, { 'X-CSRF-TOKEN': csrfToken }, (await entry.json()).changedAt)
  }
})

async function choose(page: Page, text: string | Buffer, name = '本机笔记.md') {
  await dialog(page).locator('input[type=file]').setInputFiles({
    name, mimeType: name.endsWith('.zip') ? 'application/zip' : 'text/markdown', buffer: typeof text === 'string' ? Buffer.from(text) : text,
  })
}

async function download(page: Page, button: Locator) {
  const ready = page.waitForEvent('download')
  await button.click()
  const file = await ready
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') }
}

test('mobile file review handles invalid input, warns about relative images and can be cancelled without a write', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await checkWidth(page)
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  const box = dialog(page)
  await choose(page, 'example', 'note.html')
  await expect(box.getByRole('alert')).toContainText('.md')
  await choose(page, Buffer.from([255, 254, 0]))
  await expect(box.getByRole('alert')).toContainText('UTF-8')
  await choose(page, '![图片](figures/图.png)\n<script>bad()</script>')
  await expect(box.getByLabel('文章标题')).toHaveValue('本机笔记')
  await expect(box.getByText(/检测到本机图片/)).toBeVisible()
  await expect(box.locator('img,script')).toHaveCount(0)
  await expect(box.locator('pre')).toContainText('<script>bad()</script>')
  expect(await box.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  const chooser = page.waitForEvent('filechooser')
  await box.getByRole('button', { name: '换个文件' }).click()
  await (await chooser).setFiles({ name: '笔记.md', mimeType: 'text/markdown', buffer: Buffer.from('# 重新选择\n\n正文') })
  await expect(box.getByLabel('文章标题')).toHaveValue('重新选择')
  await page.keyboard.press('Escape')
  await expect(box).not.toBeVisible()
  expect(uploads.size).toBe(0)
})

test('actual download imports as a separate private draft and never reuses article IDs or publishing flags', async ({ page, request }) => {
  const body = '## 执行过程\n\n~~~ts\n\tconst x = 1\n~~~\n\n- [x] 已测试\n\n|a|b|\n|---|---|\n|1|2|\n\n'
  const source = '\uFEFF---\nid: needle\npublish: true\nproject: needle\nsummary: 简单介绍\ntags: [Java, Queue]\n---\n# 测试: 队列\n\n' + body
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  await choose(page, source.replaceAll('\n', '\r\n'), '队列.markdown')
  const box = dialog(page)
  await expect(box.getByLabel('文章标题')).toHaveValue('测试: 队列')
  await expect(box.getByLabel('所属项目')).toHaveValue('')
  await box.getByRole('button', { name: '创建草稿' }).click()
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue(body)
  const path = page.url()
  const id = path.split('/').pop()
  expect(id).not.toBe('needle')
  await expect(page.getByLabel('标签', { exact: true })).toHaveValue('Java，Queue')
  await expect(page.getByLabel('摘要')).toHaveValue('简单介绍')
  expect((await request.get('/api/articles/' + id)).status()).toBe(404)
  expect((await request.get('/api/admin/articles/' + id)).status()).toBe(401)
  await page.getByRole('button', { name: '更多操作 · 写作' }).click()
  const file = await download(page, page.getByRole('button', { name: '导出 Markdown' }))
  expect(file.name).toBe('测试- 队列.md')
  expect(file.text).toContain('title: "测试: 队列"')
  expect(file.text).not.toMatch(/needle|publish:|project:|id:/)
  await page.getByRole('link', { name: '返回文章管理' }).click()
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  await choose(page, file.text, file.name)
  await box.getByRole('button', { name: '创建草稿' }).click()
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue(body)
  expect(page.url()).not.toBe(path)
  expect(uploads.size).toBe(2)
  await page.goto('/admin')
  await expect(page.locator('.managed-post').filter({ hasText: '测试: 队列' })).toHaveCount(2)
})

test('a blank project editor keeps its selection and retries a failed import without duplicate drafts', async ({ page }) => {
  await page.goto('/admin/write/new?project=needle')
  await page.getByRole('button', { name: '更多操作 · 写作' }).click()
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  await choose(page, '# 初稿\n\n项目记录')
  const box = dialog(page)
  await expect(box.getByLabel('所属项目')).toHaveValue('needle')
  await box.getByLabel('文章标题').fill('项目内导入')
  await page.keyboard.press('Control+s')
  await page.route('**/api/admin/articles', route => route.fulfill({ status: 503 }), { times: 1 })
  const confirm = box.getByRole('button', { name: '创建草稿' })
  await confirm.click()
  await expect(box.getByRole('alert')).toContainText('保存未成功')
  await confirm.click()
  await expect(page).toHaveURL(/\/admin\/write\/[a-f0-9-]{36}$/)
  await expect(page.getByLabel('文章标题')).toHaveValue('项目内导入')
  await expect(page.getByLabel('所属项目')).toHaveValue('needle')
  await expect(page.getByRole('button', { name: '导入 Markdown' })).toHaveCount(0)
  await page.getByLabel('正文', { exact: true }).fill('后续修改')
  await expect(page.getByText('草稿已自动保存')).toBeVisible({ timeout: 8500 })
  await page.reload()
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue('后续修改')
  expect(uploads.size).toBe(1)
})

test('editor exports current input while the management menu keeps published text and saved edits separate', async ({ page, request }) => {
  await page.getByRole('link', { name: '写文章' }).click()
  const body = page.getByLabel('正文', { exact: true })
  await page.getByLabel('文章标题').fill('笔记的两个版本')
  await body.fill('原始发布内容')
  await page.getByRole('button', { name: '发布文章' }).click()
  await expect(page).toHaveURL(/\/articles\//)
  const id = page.url().split('/').pop()
  await page.goto('/admin/write/' + id)
  await body.fill('正在修改的内容')
  await page.getByRole('button', { name: '更多操作 · 写作' }).click()
  const current = await download(page, page.getByRole('button', { name: '导出 Markdown' }))
  expect(current.text).toContain('正在修改的内容')
  await page.getByRole('button', { name: '保存草稿' }).click()
  await expect(page.getByText('草稿已保存', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: '返回文章管理' }).click()
  const row = page.locator('.managed-post').filter({ hasText: '笔记的两个版本' })
  const more = row.getByRole('button', { name: /更多操作/ })
  await page.setViewportSize({ width: 390, height: 854 })
  await more.click()
  const menu = row.locator('.menu:popover-open')
  await expect.poll(() => menu.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0)
  const saved = await download(page, row.getByRole('button', { name: '导出草稿' }))
  expect(saved.text).toBe(current.text)
  await more.click()
  const live = await download(page, row.getByRole('button', { name: '导出发布版' }))
  expect(live.text).toContain('原始发布内容')
  expect(live.text).not.toContain('正在修改的内容')
  expect((await (await request.get('/api/articles/' + id)).json()).body).toBe('原始发布内容')
})

test('dropping more than one file is rejected and a stale list cannot export the wrong revision', async ({ page }) => {
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  const box = dialog(page)
  const drop = box.getByRole('button', { name: /选择本地文件/ })
  const files = await page.evaluateHandle(() => {
    const data = new DataTransfer()
    data.items.add(new File(['# 拖放导入\n\n第一版'], 'note.md'))
    data.items.add(new File(['另一个文档'], 'other.md'))
    return data
  })
  await drop.dispatchEvent('drop', { dataTransfer: files })
  await expect(box.getByRole('alert')).toContainText('一个 Markdown 文件')
  await files.evaluate(data => data.items.remove(1))
  await drop.dispatchEvent('drop', { dataTransfer: files })
  await box.getByRole('button', { name: '创建草稿' }).click()
  await expect(page).toHaveURL(/\/admin\/write\/[a-f0-9-]{36}$/)
  await expect(page.getByLabel('文章标题')).toHaveValue('拖放导入')
  const id = page.url().split('/').pop()
  await page.getByRole('link', { name: '返回文章管理' }).click()
  const row = page.locator('.managed-post').filter({ hasText: '拖放导入' })
  await expect(row).toBeVisible()
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  const original = await page.request.get('/api/admin/articles/' + id)
  expect(original.status()).toBe(200)
  const entry = await original.json()
  await expect(await page.request.put('/api/admin/articles', {
    headers: { 'X-CSRF-TOKEN': csrfToken },
    data: { article: { ...entry.draft, body: '另一台设备保存的正文' }, version: entry.changedAt, publish: false },
  })).toBeOK()
  let downloads = 0
  page.on('download', () => { downloads++ })
  const more = row.getByRole('button', { name: /更多操作/ })
  const button = row.getByRole('button', { name: '导出 Markdown' })
  await more.click()
  await button.click()
  await expect(page.getByRole('alert')).toContainText('文章已更新')
  expect(downloads).toBe(0)
  await more.click()
  expect((await download(page, button)).text).toContain('另一台设备保存的正文')
})

const bundle = (files: Record<string, string | Buffer>) => Buffer.from(zipSync(Object.fromEntries(
  Object.entries(files).map(([name, data]) => [name, typeof data === 'string' ? Buffer.from(data) : data]),
)))

test('reviewing a ZIP on a phone loads no outside URLs, shows missing files and writes nothing on cancel', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  const writes: string[] = []
  page.on('request', req => {
    if (req.method() !== 'GET' || req.url().includes('external.example')) writes.push(req.method())
  })
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  const box = dialog(page)
  await choose(page, 'not a zip', 'error.zip')
  await expect(box.getByRole('alert')).toContainText('ZIP')
  await choose(page, bundle({
    'one.md': '# 本机笔记\n\n正文\n\n![图](missing.png)\n\n![外站](https://external.example/a.jpg)',
    'two.md': '# 配图齐全\n\n![](img.gif)', 'img.gif': testGif(), 'bad.md': Buffer.from([255]),
  }), '来自本机.zip')
  await expect(box).toContainText('已选 2 / 2 篇')
  await expect(box).toContainText('第 3 行 · missing.png')
  await expect(box).toContainText('已跳过 1 篇')
  await expect(box.locator('img')).toHaveCount(0)
  const create = box.getByRole('button', { name: /创建.*草稿/ })
  await expect(create).toBeDisabled()
  await box.getByLabel(/保留 1 处缺图/).check()
  await expect(create).toBeEnabled()
  await box.getByLabel('全选', { exact: true }).uncheck()
  await expect(create).toBeDisabled()
  await box.getByLabel('选择 two.md').check()
  await box.getByRole('button', { name: /配图齐全/ }).click()
  await expect(box.getByLabel('文章标题')).toHaveValue('配图齐全')
  expect(await box.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  await checkWidth(page)
  await box.getByRole('button', { name: '取消' }).click()
  await expect(box).not.toBeVisible()
  expect(writes).toEqual([])
})

test('an image imported into the project editor stays private and its exported ZIP creates a new draft', async ({ page, request }) => {
  await page.goto('/admin/write/new?project=needle')
  const more = page.getByRole('button', { name: '更多操作 · 写作' })
  await more.click()
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  const gif = testGif()
  const body = '![图][id]\n\n[id]: <../配图/图 一.gif> "标题"\n\n`![代码](img.gif)`'
  await choose(page, bundle({
    '笔记/正文.md': '---\ntitle: 图文往返\ntags: [笔记]\nid: needle\npublish: true\n---\n\n' + body,
    '配图/图 一.gif': gif,
  }), '项目笔记.zip')
  const box = dialog(page)
  await expect(box.getByLabel('所属项目')).toHaveValue('needle')
  await box.getByRole('button', { name: '创建草稿' }).click()
  await expect(page).toHaveURL(/\/admin\/write\/[a-f0-9-]{36}$/)
  const original = page.url()
  const input = page.getByLabel('正文', { exact: true })
  const url = (await input.inputValue()).match(/\/api\/media\/[a-f0-9-]{36}\.gif/)![0]
  await expect(input).toHaveValue(body.replace('../配图/图 一.gif', url))
  expect(await (await page.request.get(url)).body()).toEqual(gif)
  expect((await request.get(url)).status()).toBe(404)
  await more.click()
  await page.getByRole('button', { name: '导出 Markdown' }).click()
  const ready = page.waitForEvent('download')
  await page.getByRole('button', { name: /Markdown \+ 图片/ }).click()
  const file = await ready
  const exported = await readFile(await file.path())
  await page.goto('/admin')
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  await choose(page, exported, file.suggestedFilename())
  await expect(box.getByLabel('文章标题')).toHaveValue('图文往返')
  await expect(box.getByLabel('所属项目')).toHaveValue('')
  await box.getByRole('button', { name: '创建草稿' }).click()
  await expect(page).toHaveURL(/\/admin\/write\/[a-f0-9-]{36}$/)
  expect(page.url()).not.toBe(original)
  await expect(input).toHaveValue(body.replace('../配图/图 一.gif', url))
  await expect(page.getByText('已复用图库中的图片，当前仅自己可见。')).toBeVisible()
  expect(uploads.size).toBe(2)
  for (const id of uploads) expect((await request.get('/api/articles/' + id)).status()).toBe(404)
})

test('only selected ZIP articles and unique photos are sent and retry skips completed drafts', async ({ page }) => {
  const box = dialog(page)
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  const gif = testGif()
  await choose(page, bundle({
    '未选用的名字.gif': gif,
    'a.md': '# 图文批量导入\n\n![a](1.gif)', '1.gif': gif,
    'b.md': '# 图文批量导入\n\n![b](2.gif)', '2.gif': gif,
    'c.md': '# 不应导入\n\n![](3.gif) ![](未选用的名字.gif)', '3.gif': Buffer.from('unused'),
  }), '三篇.zip')
  // 等 ZIP 解析完成，再比较同一个弹窗布局中的两个按钮。
  await expect(box.getByLabel('选择 c.md')).toBeVisible()
  const close = await box.getByRole('button', { name: '关闭', exact: true }).boundingBox()
  const file = await box.getByRole('button', { name: '换个文件' }).boundingBox()
  expect(close!.y).toBeLessThan(file!.y)
  await box.getByLabel('选择 c.md').uncheck()
  await expect(box).toContainText('1 张配图')
  await box.getByRole('button', { name: /b\.md/ }).click()
  await box.getByLabel('文章标题').fill('图文批量导入修订')
  const drafts: { title: string, id: string, body: string }[] = []
  let images = 0
  page.on('request', req => {
    if (req.method() === 'POST' && req.url().endsWith('/api/admin/images')) images++
  })
  await page.route('**/api/admin/articles', route => {
    const req = route.request()
    if (req.method() === 'PUT') {
      drafts.push(req.postDataJSON().article)
      if (drafts.length === 2) return route.fulfill({ status: 503 })
    }
    return route.continue()
  })
  await box.getByRole('button', { name: '创建 2 篇草稿' }).click()
  await expect(box.getByRole('alert')).toContainText('b.md')
  await expect(box).toContainText('已创建 1 篇草稿')
  await box.getByRole('button', { name: '继续导入' }).click()
  await expect(box).not.toBeVisible()
  await expect(page.locator('.managed-post').filter({ hasText: '图文批量导入' })).toHaveCount(2)
  expect(images).toBe(1)
  expect(uploads.size).toBe(2)
  expect(drafts).toHaveLength(3)
  expect(drafts[2]).toEqual(drafts[1])
  expect(drafts[1]!.title).toBe('图文批量导入修订')
  expect(drafts[1]!.body).toBe(drafts[0]!.body.replace('![a]', '![b]'))
  const library: { name: string, url: string }[] = await (await page.request.get('/api/admin/images')).json()
  expect(library.find(image => drafts[0]!.body.includes(image.url))?.name).toMatch(/^[12]\.gif$/)
})

test('the blank editor opens the first selected ZIP draft and missing links require acknowledgement', async ({ page }) => {
  await page.goto('/admin/write/new?project=needle')
  await page.getByRole('button', { name: '更多操作 · 写作' }).click()
  await page.getByRole('button', { name: '导入 Markdown' }).click()
  const box = dialog(page)
  await choose(page, bundle({
    'skip.md': '# 跳过\n\n不导入',
    'first.md': '# 先打开这一篇\n\n![](photo.gif)\n\n![待补](missing.jpg)', 'photo.gif': testGif(),
    'last.md': '# 另一篇\n\n正文',
  }), '项目.zip')
  await box.getByLabel('选择 skip.md').uncheck()
  const create = box.getByRole('button', { name: '创建 2 篇草稿' })
  await expect(create).toBeDisabled()
  await box.getByLabel(/保留 1 处缺图/).check()
  await page.route('**/api/admin/images', route => route.fulfill({ status: 503 }), { times: 1 })
  await create.click()
  await expect(box.getByRole('alert')).toContainText('photo.gif')
  expect(uploads.size).toBe(0)
  await create.click()
  await expect(page).toHaveURL(/\/admin\/write\/[a-f0-9-]{36}$/)
  await expect(page.getByLabel('文章标题')).toHaveValue('先打开这一篇')
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue(/!\[\]\(\/api\/media\/.*\.gif\)\n\n!\[待补\]\(missing\.jpg\)/)
  expect(uploads.size).toBe(2)
  for (const id of uploads) {
    const entry = await (await page.request.get('/api/admin/articles/' + id)).json()
    expect(entry.draft.project).toBe('needle')
    expect(entry.published).toBeFalsy()
  }
  const draft = page.getByLabel('正文', { exact: true })
  const previous = await draft.inputValue()
  await page.getByRole('button', { name: '发布检查', exact: true }).click()
  await page.getByRole('button', { name: '替换图片 · 待补' }).click()
  const upload = page.waitForResponse(res => res.url().endsWith('/api/admin/images') && res.request().method() === 'POST')
  await page.getByLabel('上传替换图片').setInputFiles({ name: '补图.gif', mimeType: 'image/gif', buffer: testGif() })
  const { url } = await (await upload).json()
  await expect(page.getByRole('dialog', { name: '发布检查' })).toContainText('2 张均已加载')
  await page.getByRole('button', { name: '返回编辑' }).click()
  await expect(draft).toHaveValue(previous.replace('missing.jpg', url))
  await page.getByRole('button', { name: '保存草稿' }).click()
  await expect(page.getByText('草稿已保存', { exact: true })).toBeVisible()
  const entry = await (await page.request.get('/api/admin/articles/' + page.url().split('/').pop())).json()
  expect(entry.draft.body).toBe(previous.replace('missing.jpg', url))
  expect(entry.published).toBeFalsy()
})
