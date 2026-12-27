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
