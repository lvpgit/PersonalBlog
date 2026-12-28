import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { checkWidth, pickImage, removeTestArticle, signIn, uploadTestImage } from './studio'

const check = '/api/admin/images/check'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page) => page.getByLabel('正文', { exact: true })
const report = (page: Page) => page.getByRole('dialog', { name: '发布检查' })
const replace = (page: Page, alt: string) => button(page, '替换图片 · ' + alt)

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error })
  await signIn(page)
})

test('只检查作者提交的站内图片路径，区分可用、已回收和缺失', async ({ page, request }) => {
  const { url, headers, actions } = await uploadTestImage(page)
  const missing = '/api/media/' + randomUUID() + '.jpg'
  const data = { paths: [url, missing, url] }
  const guest = { 'X-CSRF-TOKEN': (await (await request.get('/api/session')).json()).csrfToken }
  expect((await request.post(check, { headers: guest, data })).status()).toBe(401)
  expect((await page.request.post(check, { data })).status()).toBe(403)
  for (const paths of [[], [null], [url + '?w=320'], [url.replace('.gif', '.pdf')], ['https://outside.example' + url], Array(101).fill(url)]) {
    expect((await page.request.post(check, { headers, data: { paths } })).status()).toBe(400)
  }
  const states = () => page.request.post(check, { headers, data, failOnStatusCode: true }).then(res => res.json())
  expect(await states()).toEqual({ [url]: 'ready', [missing]: 'missing' })
  await page.request.post(actions, { headers, data: { action: 'TRASH', version: 0 }, failOnStatusCode: true })
  expect(await states()).toEqual({ [url]: 'trash', [missing]: 'missing' })
  expect((await page.request.get(url)).status()).toBe(200)
  await page.goto('/admin/write/new')
  await field(page).fill('![预览图](' + url + '?w=320)')
  await page.getByLabel('文章标题').fill('检查回收站图片')
  await button(page, '发布文章').click()
  const box = report(page)
  await expect(box.getByText('已在回收站')).toBeVisible()
  await expect(box.getByRole('button', { name: '发布文章' })).toBeDisabled()
  await page.request.post(actions, { headers, data: { action: 'RESTORE', version: 1 }, failOnStatusCode: true })
  await button(page, '重新检查').click()
  await expect(box).toContainText('1 张均已加载')
  await expect(box.getByRole('button', { name: '发布文章' })).toBeEnabled()
  expect((await request.get(url)).status()).toBe(404)
})

test('选择后才发现原图被回收时，保留旧地址，恢复后可继续替换', async ({ page }) => {
  const { file, url, headers, actions } = await uploadTestImage(page)
  await page.goto('/admin/write/new')
  await field(page).fill('![截图](images/window.png)')
  await button(page, '发布检查').click()
  await replace(page, '截图').click()
  await button(page, '从图库选择').click()
  const picker = page.getByRole('dialog', { name: '从图库选择' })
  await expect(picker.getByRole('button').filter({ hasText: file.name })).toBeVisible()
  await page.request.post(actions, { headers, data: { action: 'TRASH', version: 0 }, failOnStatusCode: true })
  await pickImage(page, file.name)
  await expect(report(page).getByRole('alert')).toContainText('已在回收站')
  await expect(report(page)).toContainText('images/window.png')
  await expect(report(page)).not.toContainText('已替换')
  await page.request.post(actions, { headers, data: { action: 'RESTORE', version: 1 }, failOnStatusCode: true })
  await button(page, '从图库选择').click()
  await pickImage(page, file.name)
  await expect(report(page)).toContainText('已替换 1 处')
  await button(page, '返回编辑').click()
  await expect(field(page)).toHaveValue('![截图](' + url + ')')
})

test('同行同名配图可独立定位、取消选择、连续替换和逐次撤销', async ({ page }) => {
  const { url, file } = await uploadTestImage(page)
  await page.goto('/admin/write/new')
  const item = '![流程](<asset/missing.png> "标题")'
  const before = '`' + item + '` [下载](asset/missing.png) '
  const source = before + item + ' [' + item + '](/projects/needle)'
  const replaced = item.replace('asset/missing.png', url)
  const body = field(page)
  await body.fill(source)
  await button(page, '发布检查').click()
  const box = report(page)
  await box.getByRole('button', { name: /第 1 行.*流程/ }).last().click()
  await expect(body).toBeFocused()
  expect(await body.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd])).toEqual([
    source.lastIndexOf(item), source.lastIndexOf(item) + item.length,
  ])
  await button(page, '发布检查').click()
  await replace(page, '流程').last().click()
  await button(page, '从图库选择').click()
  await expect(page.getByRole('dialog', { name: '从图库选择' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(box).toContainText('2 处待确认')
  await button(page, '从图库选择').click()
  await pickImage(page, file.name)
  await expect(box).toContainText('1 处待确认')
  await replace(page, '流程').click()
  await page.getByLabel('上传替换图片').setInputFiles(file)
  await expect(box).toContainText('2 张均已加载')
  await expect(box).toContainText('已复用图库中的图片，当前仅自己可见')
  await button(page, '返回编辑').click()
  await expect(body).toHaveValue(before + replaced + ' [' + replaced + '](/projects/needle)')
  await body.press('Control+z')
  await expect(body).toHaveValue(before + item + ' [' + replaced + '](/projects/needle)')
  await body.press('Control+z')
  await expect(body).toHaveValue(source)
})

test('手机端上传与复查失败可重试，保留预约时间且不会直接发布', async ({ page, request }) => {
  const { file, headers, url } = await uploadTestImage(page)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/admin/write/new')
  await page.getByLabel('文章标题').fill('核对定时配图')
  await field(page).fill('![结构图]()')
  await button(page, '定时发布').click()
  const box = page.getByRole('dialog', { name: '定时发布' })
  const time = (new Date().getUTCFullYear() + 2) + '-03-20T10:25'
  await box.getByLabel(/发布时间/).fill(time)
  await replace(page, '结构图').click()
  const input = page.getByLabel('上传替换图片')
  await input.setInputFiles({ ...file, buffer: Buffer.from('不是图片') })
  await expect(box.getByRole('alert')).toContainText('可正常打开')
  await page.route('**' + check, route => route.fulfill({ status: 503 }), { times: 1 })
  await input.setInputFiles(file)
  await expect(box.getByRole('alert')).toContainText('复查未完成')
  await expect(box).toContainText('缺少图片地址')
  await checkWidth(page)
  expect(await box.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  await input.setInputFiles(file)
  await expect(box).toContainText('1 张均已加载')
  await expect(box.getByLabel(/发布时间/)).toHaveValue(time)
  expect((await request.get(url)).status()).toBe(404)
  await button(page, '确认定时').click()
  await expect(page.locator('.schedule-note')).toContainText('03.20 10:25')
  await expect(field(page)).toHaveValue('![结构图](' + url + ')')
  const id = page.url().split('/').pop()!
  const entry = await (await page.request.get('/api/admin/articles/' + id)).json()
  expect(entry.draft.body).toBe('![结构图](' + url + ')')
  expect(entry.published).toBeFalsy()
  await removeTestArticle(page, id, headers, entry.changedAt)
})

test('修复共享引用后仍须明确确认更新，发布前访客只能看旧版', async ({ page, request }) => {
  const { url, file, headers } = await uploadTestImage(page)
  const id = 'image-repair-' + randomUUID().slice(0, 8)
  const article = { id, title: '更新技术笔记的插图', body: '上一版内容' }
  const path = '/api/admin/articles/' + id
  await page.request.put('/api/admin/articles', { headers, data: { article, publish: true }, failOnStatusCode: true })
  try {
    await page.goto('/admin/write/' + id)
    const body = '![架构][图] [下载][图]\n\n[图]: <notes/没带来的图.png> "说明"'
    await field(page).fill(body)
    await button(page, '更新发布').click()
    await replace(page, '架构').click()
    await button(page, '从图库选择').click()
    await pickImage(page, file.name)
    const box = report(page)
    await expect(box).toContainText('1 张均已加载')
    const live = async () => (await (await request.get('/api/articles/' + id)).json()).body
    expect(await live()).toBe('上一版内容')
    expect((await request.get(url)).status()).toBe(404)
    await box.getByRole('button', { name: '更新发布' }).click()
    await expect(page).toHaveURL('/articles/' + id)
    expect(await live()).toBe(body.replace('![架构][图]', '![架构](' + url + ' "说明")'))
    expect(await (await request.get(url)).body()).toEqual(file.buffer)
  } finally {
    const saved = await (await page.request.get(path)).json()
    await removeTestArticle(page, id, headers, saved.changedAt)
  }
})

test('站内图按地址去重分批，外站地址不传给后端且不重复请求', async ({ page }) => {
  const paths = Array.from({ length: 101 }, () => '/api/media/' + randomUUID() + '.gif')
  const batches: string[][] = []
  const external = 'https://dummy.example' + paths[0]
  let loads = 0
  await page.route(external, route => {
    loads++
    return route.fulfill({ status: 404 })
  })
  page.on('request', req => {
    if (new URL(req.url()).pathname === check) batches.push(req.postDataJSON().paths)
  })
  await page.goto('/admin/write/new')
  const text = [...paths, paths[0], external, external].map((src, i) => '![图' + i + '](' + src + ')').join('\n')
  await field(page).fill(text)
  await button(page, '发布检查').click()
  await expect(report(page)).toContainText('104 处待确认')
  expect(batches).toEqual([paths.slice(0, 100), paths.slice(100)])
  expect(loads).toBe(1)
  await report(page).getByRole('button', { name: /第 102 行.*原图不存在/ }).click()
  await expect(field(page)).toBeFocused()
  expect(await field(page).evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd)))
    .toBe('![图101](' + paths[0] + ')')
})

test('独立引用直接更新定义，修复后即使面板未关闭也可以找回本机稿', async ({ page, context }) => {
  const { file, url } = await uploadTestImage(page)
  const tab = await context.newPage()
  await tab.goto('/admin/write/new')
  const lost = '/api/media/' + randomUUID() + '.png'
  const body = '![本地结构][图例]\n\n[图例]: <' + lost + '> "原始标题"'
  await field(tab).fill(body)
  await button(tab, '发布检查').click()
  await replace(tab, '本地结构').click()
  await tab.getByLabel('上传替换图片').setInputFiles(file)
  await expect(report(tab)).toContainText('1 张均已加载')
  await expect(tab.getByText('已暂存本机，填写标题后同步')).toBeAttached()
  await tab.close()
  await page.reload()
  await page.locator('.local summary').click()
  await page.getByRole('link', { name: '查看暂存' }).click()
  await button(page, '恢复到编辑器').click()
  await expect(field(page)).toHaveValue(body.replace(lost, url))
})
