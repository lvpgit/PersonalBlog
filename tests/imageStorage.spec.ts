import { randomUUID } from 'node:crypto'
import { test, expect, type Page } from '@playwright/test'
import { checkWidth, removeTestArticle, signIn, testGif } from './studio'

const images = '/api/admin/images'
const cache = images + '/cache'
const details = (page: Page) => page.getByRole('dialog', { name: '图片详情' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const tile = (page: Page, name: string) => page.locator('.tile').filter({ hasText: name })

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error })
  await signIn(page)
})

async function upload(page: Page) {
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const name = '图-' + randomUUID().slice(0, 8) + '.gif'
  const file = { name, mimeType: 'image/gif', buffer: testGif() }
  const response = await page.request.post(images, { headers, multipart: { file }, failOnStatusCode: true })
  const { url, reused, visible } = await response.json()
  expect([reused, visible]).toEqual([false, false])
  const path = url.replace('/api/media/', images + '/')
  return { file, headers, url, actions: path + '/actions', thumb: path + '/thumbnail' }
}

async function confirm(page: Page, action: string) {
  await button(page, action).click()
  const prompt = page.getByRole('dialog', { name: action + '？' })
  await expect(prompt.getByRole('button', { name: '取消' })).toBeFocused()
  await prompt.getByRole('button', { name: action, exact: true }).click()
  await expect(prompt).not.toBeVisible()
}

test('重复上传沿用已有地址、原名与公开范围，写操作不能绕过权限或引用保护', async ({ page, request }) => {
  const { file, headers, url, actions } = await upload(page)
  const data = { action: 'TRASH', version: 0 }
  expect((await request.get(cache)).status()).toBe(401)
  expect((await request.get(images + '?includeTrash=true')).status()).toBe(401)
  const guest = { 'X-CSRF-TOKEN': (await (await request.get('/api/session')).json()).csrfToken }
  expect((await request.delete(cache, { headers: guest })).status()).toBe(401)
  expect((await request.post(actions, { headers: guest, data })).status()).toBe(401)
  expect((await page.request.delete(cache)).status()).toBe(403)
  expect((await page.request.post(actions, { data })).status()).toBe(403)
  expect((await page.request.post(actions, { headers, data: { action: 'TRASH' } })).status()).toBe(400)
  expect((await page.request.post(actions.replace('.gif', '.pdf'), { headers, data })).status()).toBe(400)
  await page.goto('/admin/images')
  const picker = page.getByLabel('上传到图片库')
  await expect(button(page, '上传图片')).toBeEnabled()
  const same = { ...file, name: '改了文件名.gif' }
  await picker.setInputFiles(same)
  await expect(page.getByRole('status').filter({ hasText: '已复用图库中的图片' })).toContainText('已复用图库中的图片，当前仅自己可见。')
  await button(page, '查看图片').click()
  await expect(details(page).locator('h3')).toHaveText(file.name)
  await page.keyboard.press('Escape')

  const article = { id: 'same-content', title: '图片公开状态', body: '![](' + url + ')' }
  const published = await page.request.put('/api/admin/articles', { headers, data: { article, publish: true }, failOnStatusCode: true })
  try {
    expect((await page.request.post(actions, { headers, data })).status()).toBe(409)
    await picker.setInputFiles(same)
    await expect(page.getByRole('status').filter({ hasText: '已复用图库中的图片' })).toContainText('原地址当前公开')
    await expect(tile(page, file.name)).toHaveCount(1)
    await expect(tile(page, same.name)).toHaveCount(0)
    await tile(page, file.name).click()
    await expect(details(page)).toContainText('仍有引用的图片不能移入回收站')
    await expect(button(page, '移入回收站')).toHaveCount(0)
    expect(await (await request.get(url)).body()).toEqual(file.buffer)
    await page.goto('/admin/profile')
    await page.getByLabel('头像', { exact: true }).setInputFiles(same)
    await expect(page.getByText(/原地址当前公开/)).toBeVisible()
    await expect(page.getByRole('img', { name: '当前头像' })).toHaveAttribute('src', url)
  } finally {
    await removeTestArticle(page, article.id, headers, (await published.json()).changedAt)
  }
  expect((await request.get(url)).status()).toBe(404)
})

test('手机端回收与恢复保留原图，选图器排除回收站，删除需要单独确认', async ({ page, request }) => {
  const { file, url, actions, headers, thumb } = await upload(page)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/admin/images')
  const storage = page.getByRole('region', { name: '图片存储' })
  await expect(storage).toContainText('未引用')
  await expect(storage).toContainText('图片缓存')
  await checkWidth(page)
  const photo = tile(page, file.name)
  await photo.click()
  await button(page, '移入回收站').click()
  await page.keyboard.press('Escape')
  await expect(details(page)).toBeVisible()
  await confirm(page, '移入回收站')
  await expect(page.getByText(/图片已移入回收站/)).toBeVisible()
  await expect(photo).toHaveCount(0)
  expect((await request.get(url)).status()).toBe(404)
  expect(await (await page.request.get(url)).body()).toEqual(file.buffer)
  await page.getByLabel('上传到图片库').setInputFiles({ ...file, name: '同图.gif' })
  await expect(page.getByRole('alert')).toContainText('「' + file.name + '」已在回收站，请先恢复')
  await expect(page.getByRole('button', { name: /^回收站/ })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/admin/profile')
  await button(page, '从图库选择头像').click()
  const picker = page.getByRole('dialog', { name: '从图库选择' })
  await expect(picker.getByLabel('搜索图片')).toBeVisible()
  await picker.getByLabel('搜索图片').fill(file.name)
  await expect(picker.getByText('没有匹配的图片')).toBeVisible()
  await expect(picker.getByRole('button', { name: /回收站|清理缓存/ })).toHaveCount(0)
  await page.goto('/admin/images')
  const trash = page.getByRole('button', { name: /^回收站/ })
  await trash.click()
  await photo.click()
  await expect(details(page).getByText('复制地址')).toHaveCount(0)
  await checkWidth(page)
  await button(page, '恢复图片').click()
  await expect(page.getByText('图片已恢复，原地址不变。')).toBeVisible()
  await page.getByRole('button', { name: /^全部/ }).click()
  await photo.click()
  await expect(details(page).locator('.canvas img')).toHaveAttribute('src', url)
  await confirm(page, '移入回收站')
  await expect(photo).toHaveCount(0)
  await trash.click()
  await photo.click()
  expect((await page.request.post(actions, { headers, data: { action: 'PURGE', version: 1 } })).status()).toBe(409)
  await button(page, '彻底删除').click()
  const prompt = page.getByRole('dialog', { name: '彻底删除？' })
  await expect(prompt).toContainText('无法恢复')
  await prompt.getByRole('button', { name: '取消' }).click()
  await expect(await page.request.get(thumb)).toBeOK()
  await confirm(page, '彻底删除')
  await expect(page.getByText('图片及其缓存已彻底删除。')).toBeVisible()
  expect((await page.request.get(url)).status()).toBe(404)
  expect((await page.request.get(thumb)).status()).toBe(404)
  await checkWidth(page)
})

test('本机未同步的暂存稿也会阻止误删', async ({ page, context }) => {
  const { file, url } = await upload(page)
  const writer = await context.newPage()
  await writer.goto('/admin/write/new')
  await writer.getByLabel('正文', { exact: true }).fill('![](' + url + ')')
  await expect(writer.getByText('已暂存本机，填写标题后同步')).toBeVisible()
  await writer.close()
  await page.goto('/admin/images')
  await tile(page, file.name).click()
  await confirm(page, '移入回收站')
  await expect(details(page).getByRole('alert')).toContainText('本机暂存稿仍在使用')
  await page.keyboard.press('Escape')
  await button(page, '刷新图片库').click()
  await expect(tile(page, file.name)).toContainText('未引用')
  await expect(await page.request.get(url)).toBeOK()
})

test('清理后能按需重建缩略图，原文件和访问权限不变', async ({ page, request }) => {
  const { url, thumb, file } = await upload(page)
  await page.goto('/admin/images')
  await page.getByLabel('搜索图片').fill(file.name)
  await expect(tile(page, file.name).locator('img')).toHaveJSProperty('naturalWidth', 1)
  const old = await (await page.request.get(thumb)).body()
  await expect(button(page, '清理缓存')).toBeEnabled()
  await confirm(page, '清理缓存')
  await expect(page.getByText(/已清理 .* 个缓存文件/)).toBeVisible()
  await expect(button(page, '清理缓存')).toBeDisabled()
  expect(await (await page.request.get(cache)).json()).toEqual({ files: 0, bytes: 0 })
  expect(await (await page.request.get(url)).body()).toEqual(file.buffer)
  expect((await request.get(url)).status()).toBe(404)
  expect(await (await page.request.get(thumb)).body()).toEqual(old)
  expect(await (await page.request.get(cache)).json()).toEqual({ files: 1, bytes: old.length })
  await button(page, '刷新图片库').click()
  await expect(button(page, '清理缓存')).toBeEnabled()
})
