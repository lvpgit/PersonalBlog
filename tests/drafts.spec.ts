import { test, expect, type Page } from '@playwright/test'
import { checkWidth, enter, signIn } from './studio'

const path = '/api/admin/articles'
const id = 'draft-recovery'
const editor = '/admin/write/' + id
const body = (page: Page) => page.getByLabel('正文', { exact: true })
const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const sample = { id, title: '事务中的快照', body: '初稿', summary: '版本冲突', tags: ['MySQL'] }
const created = new Set<string>()

async function headers(page: Page) {
  const session = await (await page.request.get('/api/session')).json()
  return { 'X-CSRF-TOKEN': session.csrfToken }
}

async function save(page: Page, content: string, version?: number, publish = false) {
  created.add(id)
  const response = await page.request.put(path, {
    headers: await headers(page), data: { article: { ...sample, body: content }, version, publish },
  })
  await expect(response).toBeOK()
  return (await response.json()).changedAt as number
}

async function read(page: Page, articleId = id) {
  return (await page.request.get(path + '/' + articleId)).json()
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', e => { throw e })
  page.on('request', request => {
    if (request.method() === 'PUT' && request.url().endsWith(path)) created.add(request.postDataJSON().article.id)
  })
  await signIn(page)
})

test.afterEach(async ({ page, context }) => {
  await context.setOffline(false)
  for (const articleId of created) {
    const entry = await read(page, articleId)
    if (entry.changedAt) {
      await expect(await page.request.post(path + '/' + articleId + '/actions', {
        headers: await headers(page), data: { action: 'DELETE', version: entry.changedAt },
      })).toBeOK()
    }
  }
  created.clear()
})

test('untitled work survives a closed tab and syncing it removes only its own local copy', async ({ page, context }) => {
  const temporary = await context.newPage()
  await temporary.goto('/admin/write/new')
  await temporary.getByLabel('所属项目').selectOption('needle')
  await temporary.getByLabel('标签').fill('Java，索引')
  await temporary.getByLabel('摘要').fill('还没有标题')
  await body(temporary).fill('上次意外关闭的内容')
  await temporary.keyboard.press('Control+s')
  await expect(temporary.getByText('已暂存本机，填写标题后同步')).toBeVisible()
  await temporary.close()
  await page.setViewportSize({ width: 360, height: 740 })
  await page.reload()
  await page.locator('.local summary').click()
  await page.getByRole('link', { name: '查看暂存' }).click()
  await expect(page.locator('.copy')).toContainText('上次意外关闭的内容')
  await checkWidth(page)
  await action(page, '恢复到编辑器').click()
  await expect(body(page)).toHaveValue('上次意外关闭的内容')
  await expect(page.getByLabel('所属项目')).toHaveValue('needle')
  await expect(page.getByLabel('标签')).toHaveValue('Java，索引')
  await expect(page.getByLabel('摘要')).toHaveValue('还没有标题')
  await page.getByLabel('文章标题').fill('补上标题后同步')
  await expect(page.getByText('草稿已自动保存')).toBeVisible({ timeout: 9000 })
  expect((await read(page, page.url().split('/').pop())).draft.body).toBe('上次意外关闭的内容')
  await page.goto('/admin/write/new')
  await expect(body(page)).toHaveValue('')
  await expect(page.locator('.local')).toHaveCount(0)
})

test('local copies can reopen a filtered-out article and recover a deleted one as a new draft', async ({ page, context }) => {
  const version = await save(page, '服务端原稿')
  const temporary = await context.newPage()
  await temporary.goto(editor)
  await expect(body(temporary)).toHaveValue('服务端原稿')
  await context.setOffline(true)
  await body(temporary).fill('待找回的改动')
  await expect(temporary.getByText('离线 · 已暂存本机')).toBeVisible()
  await temporary.close()
  await context.setOffline(false)
  await page.reload()
  await page.getByLabel('搜索文章').fill('不存在的筛选词')
  await expect(page.getByText('没有匹配的文章。')).toBeVisible()
  const local = page.locator('.local')
  await local.locator('summary').click()
  await local.getByRole('link', { name: '查看暂存' }).click()
  await expect(body(page)).toHaveValue('服务端原稿')
  await expect(local).toContainText('待找回的改动')
  await page.getByRole('link', { name: '返回文章管理' }).click()
  await expect(page.getByText('没有匹配的文章。')).toBeVisible()
  await expect(await page.request.post(path + '/' + id + '/actions', {
    headers: await headers(page), data: { action: 'DELETE', version },
  })).toBeOK()
  created.delete(id)
  await local.locator('summary').click()
  await local.getByRole('link', { name: '查看暂存' }).click()
  await action(page, '恢复到编辑器').click()
  await expect(body(page)).toHaveValue('待找回的改动')
  await action(page, '保存草稿').click()
  await expect(page).toHaveURL(/write\/[a-f0-9-]{36}$/)
  expect((await page.request.get(path + '/' + id)).status()).toBe(404)
})

test('an offline editor resumes as a draft and never publishes in the background', async ({ page, context, request }) => {
  await save(page, '访客看到的版本', undefined, true)
  await page.goto(editor)
  await expect(body(page)).toHaveValue('访客看到的版本')
  await context.setOffline(true)
  await body(page).fill('离线修改的段落')
  await expect(page.getByText('离线 · 已暂存本机')).toBeVisible()
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(action(page, '更新发布')).toBeDisabled()
  await expect(body(page)).toHaveValue('离线修改的段落')
  await context.setOffline(false)
  await expect(page.getByText('草稿已自动保存')).toBeVisible({ timeout: 9000 })
  expect((await read(page)).draft.body).toBe('离线修改的段落')
  expect((await (await request.get('/api/articles/' + id)).json()).body).toBe('访客看到的版本')
})

test('a transient server outage retries only the draft, independent of browser online events', async ({ page }) => {
  await page.goto('/admin/write/new')
  await page.clock.install()
  await page.route('**/api/admin/articles', route => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByLabel('文章标题').fill('服务器短时不可用')
  await body(page).fill('不能误发布')
  await action(page, '发布文章').click()
  await expect(page.getByText(/暂时无法连接服务器/)).toBeVisible()
  await page.clock.fastForward(16000)
  await expect(page.getByText('草稿已自动保存')).toBeVisible()
  const entry = await read(page, page.url().split('/').pop())
  expect(entry.draft.body).toBe('不能误发布')
  expect(entry.published).toBeFalsy()
})

test('reviewing a conflict twice rechecks the version and preserves the displaced server draft', async ({ page }) => {
  const first = await save(page, '第一稿')
  await page.goto(editor)
  await expect(body(page)).toHaveValue('第一稿')
  const next = await save(page, '另一窗口先保存', first)
  await body(page).fill('当前页面修改')
  await action(page, '保存草稿').click()
  await action(page, '对比修改').click()
  const comparison = page.getByRole('dialog', { name: '对比未同步修改' })
  await expect(comparison.locator('.removed code')).toHaveText('另一窗口先保存')
  await expect(comparison.locator('.added code')).toHaveText('当前页面修改')
  await save(page, '对比期间的新稿', next)
  await action(page, '保留本机修改').click()
  await expect(comparison).not.toBeVisible()
  await expect(action(page, '对比修改')).toBeEnabled()
  expect((await read(page)).draft.body).toBe('对比期间的新稿')
  await page.setViewportSize({ width: 320, height: 680 })
  await action(page, '对比修改').click()
  await expect(comparison.locator('.removed code')).toHaveText('对比期间的新稿')
  expect(await comparison.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  await checkWidth(page)
  await action(page, '保留本机修改').click()
  await expect(page.getByText('草稿已保存')).toBeVisible()
  expect((await read(page)).draft.body).toBe('当前页面修改')
  await action(page, '历史版本').click()
  await expect(page.locator('dialog article')).toContainText('对比期间的新稿')
})

test('stale local recovery pauses autosave and can keep a separate article', async ({ page }) => {
  const version = await save(page, '原文')
  await page.goto(editor)
  await body(page).fill('关闭前的内容')
  await expect(page.getByText('已暂存本机，待同步')).toBeVisible()
  await page.goto('/admin')
  const next = await save(page, '远端的内容', version)
  await page.goto(editor)
  await action(page, '恢复到编辑器').click()
  await expect(page.getByRole('alert')).toContainText('自动保存已暂停')
  await action(page, '对比修改').click()
  await action(page, '另存为新草稿').click()
  await expect(page).toHaveURL(/write\/[a-f0-9-]{36}$/)
  const copyId = page.url().split('/').pop()
  expect((await read(page, copyId)).draft.body).toBe('关闭前的内容')
  await body(page).fill('继续编辑副本')
  await action(page, '保存草稿').click()
  await expect(page.getByText('草稿已保存')).toBeVisible()
  expect((await read(page, copyId)).draft.body).toBe('继续编辑副本')
  expect((await read(page)).changedAt).toBe(next)
})

test('accepting the server version requires confirmation and clears the unsynced copy', async ({ page }) => {
  const version = await save(page, '初稿')
  await page.goto(editor)
  await expect(body(page)).toHaveValue('初稿')
  const next = await save(page, '新稿', version)
  await body(page).fill('打算放弃的修改')
  await action(page, '保存草稿').click()
  await expect(page.getByText('本机修改已暂存')).toBeVisible()
  await action(page, '对比修改').click()
  await action(page, '使用服务器版本').click()
  const box = page.getByRole('dialog', { name: '使用服务器版本？' })
  await box.getByRole('button', { name: '使用服务器版本' }).click()
  await expect(body(page)).toHaveValue('新稿')
  await expect(page.getByText('已载入服务器版本')).toBeVisible()
  await expect(page.locator('.local')).toHaveCount(0)
  await page.reload()
  await expect(body(page)).toHaveValue('新稿')
  await expect(page.locator('.local')).toHaveCount(0)
  expect((await read(page)).changedAt).toBe(next)
})

test('local copies can be removed individually and signing out clears the remaining copies', async ({ page }) => {
  for (const text of ['第一份暂存', '第二份暂存']) {
    await page.goto('/admin/write/new')
    await body(page).fill(text)
    await expect(page.getByText('已暂存本机，填写标题后同步')).toBeVisible()
  }
  await page.goto('/admin')
  await page.locator('.local summary').click()
  await expect(page.locator('.copy')).toHaveCount(2)
  await page.locator('.copy').filter({ hasText: '第一份暂存' }).getByRole('button').click()
  await action(page, '移除暂存').click()
  await expect(page.locator('.copy')).toHaveCount(1)
  await action(page, '退出登录').click()
  await expect(page).toHaveURL(/\/admin\/login$/)
  await enter(page)
  await expect(page.getByRole('heading', { name: '文章管理' })).toBeVisible()
  await page.goto('/admin/write/new')
  await expect(body(page)).toHaveValue('')
  await expect(page.locator('.local')).toHaveCount(0)
})

test('two windows retain independent unsynced edits and old copies expire after seven days', async ({ page, context }) => {
  const other = await context.newPage()
  await save(page, '同步稿')
  await Promise.all([page.goto(editor), other.goto(editor)])
  await Promise.all([page.getByLabel('文章标题').clear(), other.getByLabel('文章标题').clear()])
  await body(page).fill('窗口一未同步')
  await body(other).fill('窗口二未同步')
  for (const tab of [page, other]) await expect(tab.getByText('已暂存本机，填写标题后同步')).toBeVisible()
  await other.close()
  await page.reload()
  await expect(page.locator('.copy')).toHaveCount(2)
  await page.locator('.copy').filter({ hasText: '窗口一未同步' }).getByRole('button', { name: '恢复到编辑器' }).click()
  await page.getByLabel('文章标题').fill('同步其中一份')
  await action(page, '保存草稿').click()
  await expect(page.getByText('草稿已保存')).toBeVisible()
  await expect(page.locator('.copy')).toHaveCount(1)
  await expect(page.locator('.copy')).toContainText('窗口二未同步')
  await page.clock.setFixedTime(new Date(Date.now() + 8 * 86400000))
  await page.reload()
  await expect(body(page)).toHaveValue('窗口一未同步')
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => {
      const open = indexedDB.open('personal-blog-editor')
      open.onsuccess = () => resolve(open.result)
    })
    return new Promise<number>(resolve => {
      const count = db.transaction('drafts').objectStore('drafts').count()
      count.onsuccess = () => { db.close(); resolve(count.result) }
    })
  })).toBe(0)
  await expect(page.locator('.local')).toHaveCount(0)
})

test('edits made while the first save is in flight remain recoverable', async ({ page }) => {
  await page.goto('/admin/write/new')
  const release = Promise.withResolvers<void>()
  const pending = Promise.withResolvers<void>()
  await page.route('**/api/admin/articles', async route => {
    const response = await route.fetch()
    pending.resolve()
    await release.promise
    await route.fulfill({ response })
  }, { times: 1 })
  await page.getByLabel('文章标题').fill('第一次保存')
  await body(page).fill('请求已发出')
  await action(page, '保存草稿').click()
  await pending.promise
  await body(page).fill('保存期间继续输入')
  await page.getByLabel('文章标题').clear()
  release.resolve()
  await expect(page).toHaveURL(/write\/[a-f0-9-]{36}$/)
  await expect(page.getByText('已暂存本机，填写标题后同步')).toBeVisible()
  await page.reload()
  await expect(body(page)).toHaveValue('请求已发出')
  await action(page, '恢复到编辑器').click()
  await expect(body(page)).toHaveValue('保存期间继续输入')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('without browser storage the online save and export remain available', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', {
    get: () => { throw new DOMException('Disabled', 'SecurityError') },
  }))
  await page.goto('/admin/write/new')
  await body(page).fill('尚未同步')
  await expect(page.getByText(/本机暂存不可用/)).toBeVisible()
  await expect(action(page, '导出 Markdown')).toBeEnabled()
  await page.getByLabel('文章标题').fill('禁用浏览器存储')
  await action(page, '保存草稿').click()
  await expect(page.getByText('草稿已保存')).toBeVisible()
})
