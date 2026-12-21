import { test, expect, type Page } from '@playwright/test'
import { checkWidth, signIn } from './studio'

const id = 'history-example'
const editor = '/admin/write/' + id
const path = '/api/admin/articles/' + id
const versions = path + '/versions'
const first = {
  id, title: '索引笔记初稿', summary: '一次排查记录', tags: ['SQL', '索引'], project: 'needle',
  body: '## 慢查询\n\n```sql\nSELECT * FROM logs;\n```',
}
const second = {
  id, title: '索引与查询计划', summary: '从执行计划中读出扫描范围', tags: ['MySQL'],
  body: '## 慢查询\n\n```sql\nSELECT id FROM logs;\n```\n\n`<b>示例</b>`',
}

async function headers(page: Page) {
  const { csrfToken } = await (await page.request.get('/api/session')).json()
  return { 'X-CSRF-TOKEN': csrfToken }
}

async function write(page: Page, article: typeof second, version?: number, publish = true) {
  const response = await page.request.put('/api/admin/articles', {
    headers: await headers(page), data: { article, publish, version },
  })
  await expect(response).toBeOK()
  return (await response.json()).changedAt as number
}

const history = (page: Page) => page.getByRole('dialog', { name: '历史版本', exact: true })
const confirmation = (page: Page) => page.getByRole('dialog', { name: '恢复为草稿？' })

test.beforeEach(async ({ page }) => {
  page.on('pageerror', e => { throw e })
  await signIn(page)
})

test.afterEach(async ({ page }) => {
  const entry = await page.request.get(path)
  if (entry.status() === 404) return
  await expect(entry).toBeOK()
  const response = await page.request.post(path + '/actions', {
    headers: await headers(page), data: { action: 'DELETE', version: (await entry.json()).changedAt },
  })
  await expect(response).toBeOK()
})

test('published revisions are author-only, scoped to one article and protected on restore', async ({ page, request }) => {
  const version = await write(page, second, await write(page, first))
  const list = await (await page.request.get(versions)).json()
  expect(list.map((v: { title: string }) => v.title)).toEqual([second.title, first.title])
  expect(list[0]).not.toHaveProperty('body')
  const old = versions + '/' + list[1].id
  expect((await request.get(versions)).status()).toBe(401)
  expect((await request.get(old)).status()).toBe(401)
  expect((await page.request.get('/api/admin/articles/other/versions/' + list[1].id)).status()).toBe(404)
  expect((await page.request.post(old + '/restore', { data: { version } })).status()).toBe(403)
  expect((await (await page.request.get(path)).json()).draft).toBeFalsy()
})

test('compare from the article menu, restore a draft and only publish it explicitly', async ({ page, request }) => {
  await write(page, second, await write(page, first))
  await page.reload()
  const row = page.locator('.managed-post').filter({ hasText: second.title })
  await row.getByRole('button', { name: /更多操作/ }).click()
  await row.getByRole('button', { name: '历史版本' }).click()
  const box = history(page)
  await expect(box.locator('h1')).toHaveText(second.title)
  await box.getByRole('button', { name: /第 1 版/ }).click()
  await expect(box.locator('h1')).toHaveText(first.title)
  await expect(box.locator('article')).toContainText('项目记录')
  await expect(box.locator('article code')).toContainText('SELECT *')
  await box.getByText('对比修改').click()
  await expect(box.locator('dt')).toHaveText(['标题', '摘要', '所属项目', '标签'])
  await expect(box.locator('.removed code')).toHaveText('SELECT * FROM logs;')
  await expect(box.locator('.added code')).toHaveText(['SELECT id FROM logs;', '', '`<b>示例</b>`'])
  await box.getByText('恢复为草稿').click()
  await confirmation(page).getByText('恢复为草稿', { exact: true }).click()
  await expect(box).not.toBeVisible()
  await expect(page).toHaveURL(new RegExp(editor + '$'))
  await expect(page.getByText('第 1 版已恢复为草稿')).toBeVisible()
  expect((await (await request.get('/api/articles/' + id)).json()).title).toBe(second.title)
  await page.reload()
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue(first.body)
  await expect(page.getByLabel('所属项目')).toHaveValue('needle')
  await expect(page.getByLabel('摘要')).toHaveValue(first.summary)
  await expect(page.getByLabel('标签')).toHaveValue('SQL，索引')
  await page.getByRole('button', { name: '更新发布' }).click()
  await expect(page.locator('article h1')).toHaveText(first.title)
  expect(await (await page.request.get(versions)).json()).toHaveLength(3)
})

test('cancel preserves unsaved input and a concurrent draft blocks stale restores', async ({ page }) => {
  const version = await write(page, second, await write(page, first), false)
  await page.goto(editor)
  await page.clock.install()
  await page.getByLabel('正文', { exact: true }).fill('未保存的输入')
  await page.getByRole('button', { name: '历史版本' }).click()
  const box = history(page)
  await box.getByText('对比修改').click()
  await expect(box.locator('.direction')).toContainText('编辑中的内容')
  await expect(box.locator('.added code')).toHaveText('未保存的输入')
  await page.keyboard.press('Control+s')
  await page.clock.fastForward(3500)
  expect((await (await page.request.get(path)).json()).changedAt).toBe(version)
  await box.getByText('恢复为草稿').click()
  await expect(confirmation(page)).toContainText('未保存内容和现有草稿将被替换')
  expect(await confirmation(page).evaluate(el => el.clientWidth)).toBeLessThan(500)
  await confirmation(page).getByText('取消').click()
  await page.keyboard.press('Escape')
  await expect(box).not.toBeVisible()
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue('未保存的输入')
  await page.getByRole('button', { name: '历史版本' }).click()
  await write(page, { ...second, body: '另一窗口写入' }, version, false)
  await box.getByText('恢复为草稿').click()
  await confirmation(page).getByText('恢复为草稿', { exact: true }).click()
  await expect(box.getByRole('alert')).toContainText('另一页面已修改')
  expect((await (await page.request.get(path)).json()).draft.body).toBe('另一窗口写入')
  await box.getByRole('button', { name: '关闭历史版本' }).click()
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue('未保存的输入')
})

test('a single withdrawn version can replace a draft without becoming public', async ({ page, request }) => {
  const version = await write(page, first)
  await expect(await page.request.post(path + '/actions', {
    headers: await headers(page), data: { action: 'WITHDRAW', version },
  })).toBeOK()
  await page.goto(editor + '?history=1')
  const box = history(page)
  await expect(box.locator('h1')).toHaveText(first.title)
  await expect(box.getByText('对比修改')).toBeDisabled()
  await box.getByRole('button', { name: '关闭历史版本' }).click()
  await page.getByLabel('正文', { exact: true }).fill('修改后保存')
  await page.getByRole('button', { name: '保存草稿' }).click()
  await expect(page.getByText('草稿已保存')).toBeVisible()
  await page.getByRole('button', { name: '历史版本' }).click()
  await box.getByText('对比修改').click()
  await expect(box.locator('.direction')).toContainText('当前草稿')
  await box.getByText('恢复为草稿').click()
  await expect(confirmation(page)).toContainText('现有草稿将被替换')
  await confirmation(page).getByText('恢复为草稿', { exact: true }).click()
  await expect(box).not.toBeVisible()
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue(first.body)
  await expect(page.getByRole('button', { name: '重新发布' })).toBeVisible()
  expect((await request.get('/api/articles/' + id)).status()).toBe(404)
  expect(await (await page.request.get(versions)).json()).toHaveLength(1)
})

test('private draft history supports comparisons and undo without creating a publication', async ({ page, request }) => {
  const original = await write(page, first, undefined, false)
  await write(page, second, original, false)
  const path = versions + '?includeDrafts=true'
  expect((await request.get(path)).status()).toBe(401)
  expect(await (await page.request.get(versions)).json()).toEqual([])
  const [old] = await (await page.request.get(path)).json()
  expect(old.savedAt).toBe(original)
  expect(old.publishedAt).toBeFalsy()
  expect(old).not.toHaveProperty('body')
  expect((await request.get(versions + '/' + old.id)).status()).toBe(401)
  await page.reload()
  const row = page.locator('.managed-post').filter({ hasText: second.title })
  await row.getByRole('button', { name: /更多操作/ }).click()
  await row.getByRole('button', { name: '历史版本' }).click()
  const box = history(page)
  await expect(box.getByRole('button', { name: /草稿记录/ })).toBeVisible()
  await expect(box.locator('h1')).toHaveText(first.title)
  await box.getByText('对比修改').click()
  await expect(box.locator('.removed code')).toHaveText('SELECT * FROM logs;')
  await box.getByText('恢复为草稿').click()
  await confirmation(page).getByRole('button', { name: '恢复为草稿' }).click()
  await expect(page.getByLabel('文章标题')).toHaveValue(first.title)
  expect((await request.get('/api/articles/' + id)).status()).toBe(404)
  await page.setViewportSize({ width: 320, height: 680 })
  await page.getByRole('button', { name: '历史版本' }).click()
  await expect(box.locator('h1')).toHaveText(second.title)
  await expect(box.getByLabel('查看版本').locator('option')).toHaveCount(2)
  await checkWidth(page)
})

test('phone version picker supports comparisons and stays inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  const draft = await write(page, first, undefined, false)
  await page.goto(editor)
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue(first.body)
  await page.getByRole('button', { name: '历史版本' }).click()
  await expect(history(page)).toContainText('还没有历史版本')
  await page.keyboard.press('Escape')
  await write(page, second, await write(page, first, draft))
  await page.reload()
  await page.getByRole('button', { name: '历史版本' }).click()
  const box = history(page)
  await box.getByLabel('查看版本').selectOption({ index: 1 })
  await expect(box.locator('h1')).toHaveText(first.title)
  await box.getByText('对比修改').click()
  await expect(box.locator('.direction')).toContainText('第 1 版')
  await expect(box.getByLabel('对比版本').locator('option:checked')).toHaveText('第 2 版')
  expect(await box.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  await checkWidth(page)
  await box.getByText('恢复为草稿').click()
  await expect(confirmation(page)).toBeVisible()
  expect(await confirmation(page).evaluate(el => el.clientHeight)).toBeLessThan(500)
  await page.keyboard.press('Escape')
  await expect(confirmation(page)).not.toBeVisible()
  await expect(box).toBeVisible()
})
