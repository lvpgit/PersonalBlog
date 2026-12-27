import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { checkWidth, removeTestArticle, signIn } from './studio'

const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64')
const dialog = (page: Page) => page.getByRole('dialog', { name: '导出文章' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const picture = 'Markdown + 图片'

async function upload(page: Page) {
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const response = await page.request.post('/api/admin/images', {
    headers, multipart: { file: { name: '项目示意图.gif', mimeType: 'image/gif', buffer: gif } }, failOnStatusCode: true,
  })
  const { url }: { url: string } = await response.json()
  return { headers, url, local: url.replace('/api/media/', 'images/') }
}

async function exportInput(page: Page) {
  await button(page, '更多操作 · 写作').click()
  await button(page, '导出 Markdown').click()
}

async function download(page: Page, format: string) {
  const ready = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: format }).click()
  const file = await ready
  await expect(dialog(page)).not.toBeVisible()
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) }
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', e => { throw e })
  await signIn(page)
})

test('the mobile editor offers the original Markdown or an offline ZIP without saving or changing the input', async ({ page, request }) => {
  const { url, local } = await upload(page)
  expect((await request.get(url)).status()).toBe(404)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/admin/write/new')
  const seen: string[] = []
  page.on('request', req => {
    if (req.url().includes('/api/media/') || req.method() === 'PUT') seen.push(new URL(req.url()).pathname)
  })
  const text = (path: string) => `![结构图](${path} "配图")\n\n示例 ` + '`![](' + url + ')`\n\n![外链](https://external.example' + url + ')'
  const body = page.getByLabel('正文', { exact: true })
  await body.fill(text(url))
  await exportInput(page)
  await expect(dialog(page)).toContainText('1 张站内原图')
  await checkWidth(page)
  const plain = await download(page, '仅 Markdown')
  expect(plain.name).toBe('未命名.md')
  expect(plain.bytes.toString()).toContain(text(url))
  expect(seen).toEqual([])
  await exportInput(page)
  const offline = await download(page, picture)
  expect(offline.name).toBe('未命名.zip')
  const files = unzipSync(offline.bytes)
  expect(Object.keys(files)).toEqual([plain.name, local])
  expect(Buffer.from(files[local]!)).toEqual(gif)
  expect(strFromU8(files[plain.name]!)).toBe(plain.bytes.toString().replace(text(url), text(local)))
  expect(seen).toEqual([url])
  await expect(body).toHaveValue(text(url))
  expect((await request.get(url)).status()).toBe(404)
})

test('a batch exports the selected versions, shares original files and keeps selection on cancellation', async ({ page }) => {
  const { headers, url, local } = await upload(page)
  const live = await upload(page)
  const title = '同名图文导出测试'
  const versions = new Map<string, number>()
  const rows = page.locator('.managed-post').filter({ hasText: title })
  const save = async (id: string, body: string, publish: boolean) => {
    const data = { article: { id, title, body }, version: versions.get(id), publish }
    const saved = await page.request.put('/api/admin/articles', { headers, data, failOnStatusCode: true })
    versions.set(id, (await saved.json()).changedAt)
  }
  try {
    for (const id of ['archive-a', 'archive-b']) {
      await save(id, '发布稿 ![封面](' + live.url + ')', true)
      await save(id, '草稿 ![图](' + url + ')\n\n![图][id]\n\n[id]: https://blog.example' + url + '?v=1', false)
    }
    await page.getByLabel('搜索文章').fill(title)
    await expect(rows).toHaveCount(2)
    const requests: string[] = []
    page.on('request', req => {
      if (req.url().includes('/api/media/')) requests.push(new URL(req.url()).pathname)
    })
    await page.getByLabel('全选本页文章').check()
    await button(page, '批量导出').click()
    await expect(dialog(page)).toContainText('已选 2 篇')
    let resume!: () => void
    const paused = new Promise<void>(resolve => { resume = resolve })
    await page.route('**' + url, async route => {
      await paused
      await route.continue()
    }, { times: 1 })
    const cancelled = page.waitForEvent('requestfailed', req => req.url().endsWith(url))
    const started = page.waitForRequest('**' + url)
    await dialog(page).getByRole('button', { name: picture }).click()
    await started
    await expect(dialog(page).getByRole('status')).toContainText('0 / 1')
    await page.keyboard.press('Escape')
    resume()
    await cancelled
    await expect(dialog(page)).not.toBeVisible()
    await expect(page.getByLabel('全选本页文章')).toBeChecked()
    await button(page, '批量导出').click()
    const result = await download(page, picture)
    const files = unzipSync(result.bytes)
    expect(result.name).toBe('文章导出.zip')
    expect(Object.keys(files)).toEqual(['01-草稿-' + title + '.md', '02-草稿-' + title + '.md', local])
    for (const key of Object.keys(files).slice(0, 2)) {
      expect(strFromU8(files[key]!)).toContain('草稿 ![图](' + local + ')\n\n![图][id]\n\n[id]: ' + local)
    }
    await expect(page.getByLabel('全选本页文章')).not.toBeChecked()
    expect(requests).toEqual([url, url])
    await rows.first().getByRole('button', { name: /更多操作/ }).click()
    await rows.first().getByRole('button', { name: '导出发布版' }).click()
    const published = unzipSync((await download(page, picture)).bytes)
    expect(Object.keys(published)).toEqual([title + '.md', live.local])
    expect(strFromU8(published[title + '.md']!)).toContain('发布稿 ![封面](' + live.local + ')')
    expect(requests).toEqual([url, url, live.url])
  } finally {
    for (const [id, version] of versions) await removeTestArticle(page, id, headers, version)
  }
})

test('missing media never produces a partial archive and can be retried', async ({ page }) => {
  const first = await upload(page)
  const last = await upload(page)
  await page.goto('/admin/write/new')
  await page.getByLabel('正文', { exact: true }).fill('![](' + first.url + ')\n![](' + last.url + ')')
  await page.route('**' + last.url, route => route.fulfill({ status: 404 }), { times: 1 })
  let downloads = 0
  page.on('download', () => { downloads++ })
  await exportInput(page)
  await dialog(page).getByRole('button', { name: picture }).click()
  await expect(dialog(page).getByRole('alert')).toContainText('第 2 行')
  expect(downloads).toBe(0)
  const files = unzipSync((await download(page, picture)).bytes)
  expect(Object.keys(files)).toEqual(['未命名.md', first.local, last.local])
  expect(downloads).toBe(1)
})
