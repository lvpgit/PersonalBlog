import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { checkWidth, pickImage, removeTestArticle, signIn, uploadTestImage } from './studio'

const url = '/admin/images?view=check'
const api = '/api/admin/images/references'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const row = (page: Page, value: string) => page.locator('.references article').filter({ hasText: value })
const selected = (field: HTMLTextAreaElement) => field.value.slice(field.selectionStart, field.selectionEnd)

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error })
  await signIn(page)
})

async function withPost(page: Page, use: (post: {
  id: string, title: string, save: (body: string, publish?: boolean) => Promise<number>
}) => Promise<void>) {
  const id = 'check-' + randomUUID().slice(0, 8)
  const title = '文章配图检查 ' + id
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  let version: number | undefined
  async function save(body: string, publish = true) {
    const data = { article: { id, title, body }, publish, version }
    const response = await page.request.put('/api/admin/articles', { headers, data, failOnStatusCode: true })
    const result = await response.json()
    version = result.changedAt
    return result.changedAt
  }
  try {
    await use({ id, title, save })
  } finally {
    if (version) {
      const record = await (await page.request.get('/api/admin/articles/' + id)).json()
      await removeTestArticle(page, id, headers, record.changedAt)
    }
  }
}

test('只返回公开稿的位置，缓存命中也要求作者登录，不返回正文或外站查询参数', async ({ page, request }) => {
  await withPost(page, async ({ id, save }) => {
    const source = async () => {
      const response = await page.request.get(api, { failOnStatusCode: true })
      expect(response.headers()['cache-control']).toContain('no-store')
      return (await response.json()).sources.find((item: { id: string }) => item.id === id)
    }
    await save('![草稿](notes/a.jpg)', false)
    expect(await source()).toBeUndefined()
    const version = await save('发布稿正文\n\n`![示例](./example.png)`\n\n![流程][图]\n\n[图]: https://img.invalid/one.png?q=redact#part')
    await save('![草稿](notes/a.jpg)', false)
    const report = await source()
    expect(report.version).toBe(version)
    expect(report.images).toEqual([{ label: '流程', line: 5, kind: 'external', path: 'https://img.invalid/one.png' }])
    expect(report.body).toBeUndefined()
    for (const path of [api, api + '?external=1']) expect((await request.get(path)).status()).toBe(401)
    await save('更新时已去掉图片。')
    expect(await source()).toBeUndefined()
  })
})

test('从图片库定位移动后的配图，复用图库、保留草稿、确认更新后才消除告警', async ({ page, request }) => {
  const { file, url: photo } = await uploadTestImage(page)
  await withPost(page, async ({ id, title, save }) => {
    const broken = '![调用关系](<notes/调用 (2).png> "原始标题")'
    const live = '旧版\n\n' + broken
    await save(live)
    const draft = '草稿内容\n\n`' + broken + '`\n\n新段落\n\n' + broken
    await save(draft, false)
    await page.goto('/admin/images')
    await page.getByRole('link', { name: '配图检查' }).click()
    await page.getByLabel('搜索配图').fill(title)
    await expect(row(page, title)).toHaveCount(1)
    await expect(row(page, title)).toContainText('第 3 行')
    await row(page, title).getByRole('link', { name: '定位修复' }).click()
    const field = page.getByLabel('正文', { exact: true })
    await expect(field).toHaveValue(draft)
    await expect.poll(() => field.evaluate(selected)).toBe(broken)
    expect(await field.evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(draft.lastIndexOf(broken))
    await expect(page.getByText('已定位到草稿第 7 行的配图。')).toBeVisible()
    await button(page, '检查并替换').click()
    await expect(button(page, '替换图片 · 调用关系')).toHaveAttribute('aria-expanded', 'true')
    await button(page, '从图库选择').click()
    await pickImage(page, file.name)
    const dialog = page.getByRole('dialog', { name: '发布检查' })
    await expect(dialog).toContainText('1 张均已加载')
    expect((await (await request.get('/api/articles/' + id)).json()).body).toBe(live)
    expect((await request.get(photo)).status()).toBe(404)
    await button(page, '返回编辑').click()
    const fixed = draft.slice(0, draft.lastIndexOf(broken)) + broken.replace('notes/调用 (2).png', photo)
    await expect(field).toHaveValue(fixed)
    await button(page, '保存草稿').click()
    await expect(page.getByText('草稿已保存', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: '返回配图检查' }).click()
    await expect(row(page, title)).toContainText('本机或相对路径')
    await row(page, title).getByRole('link', { name: '定位修复' }).click()
    await expect(page.getByText(/当前草稿中无法确认/)).toBeVisible()
    await expect(field).toHaveValue(fixed)
    await expect(button(page, '检查并替换')).toHaveCount(0)
    await button(page, '更新发布').click()
    await expect(page).toHaveURL('/articles/' + id)
    await page.goto(url)
    await expect(row(page, title)).toContainText('原图存在')
    expect((await (await request.get('/api/articles/' + id)).json()).body).toBe(fixed)
    expect(await (await request.get(photo)).body()).toEqual(file.buffer)
  })
})

test('外站仅主动检查，重复地址只加载一次，内嵌图不算通过', async ({ page }) => {
  await withPost(page, async ({ title, save }) => {
    const remote = 'https://img.invalid/picture.png?name=test_parameter#example'
    await save('![一](' + remote + ')\n![二](' + remote + ')\n![像素](data:image/png;base64,QUJD)')
    let loads = 0
    await page.route('https://img.invalid/**', route => {
      loads++
      expect(route.request().headers()['referer']).toBeUndefined()
      return route.fulfill({ status: 404 })
    })
    await page.goto(url)
    await page.getByLabel('搜索配图').fill(title)
    await expect(row(page, title)).toHaveCount(3)
    await expect(row(page, '外站未检查')).toHaveCount(2)
    await expect(page.locator('.references')).not.toContainText('test_parameter')
    await expect(page.getByText(/所有配图均未检查/)).toBeVisible()
    expect(loads).toBe(0)
    await page.getByRole('button', { name: /检查外站图片/ }).click()
    await expect(row(page, '加载失败')).toHaveCount(2)
    await expect(row(page, '内嵌图片')).toHaveCount(1)
    expect(loads).toBe(1)
    await page.getByRole('button', { name: /^需修复/ }).click()
    await expect(row(page, title)).toHaveCount(2)
    await page.getByRole('button', { name: /^未检查/ }).click()
    await expect(row(page, title)).toHaveCount(1)
  })
})

test('手机可翻页筛选，检查中断可重试，旧结果不会选中更新后的另一张图', async ({ page }) => {
  await withPost(page, async ({ id, title, save }) => {
    const lines = Array.from({ length: 22 }, (_, i) => '![配图 ' + i + '](figures/流程-' + i + '.png)')
    await save(lines.join('\n'))
    await page.setViewportSize({ width: 320, height: 690 })
    // 保留拦截器，只让首次请求失败，避免撤销拦截时卡住并行加载的字体。
    let attempts = 0
    await page.route('**' + api, route => ++attempts === 1 ? route.fulfill({ status: 503 }) : route.continue())
    await page.goto(url)
    await expect(page.getByRole('alert')).toContainText('配图检查未完成')
    await expect(row(page, title)).toHaveCount(0)
    await button(page, '重新检查').click()
    await page.getByLabel('搜索配图').fill(title)
    await expect(row(page, title)).toHaveCount(20)
    expect(attempts).toBe(2)
    await checkWidth(page)
    const filter = page.getByRole('button', { name: /^需修复/ })
    await filter.click()
    await button(page, '下一页').click()
    await expect(row(page, title)).toHaveCount(2)
    await row(page, title).last().getByRole('link', { name: '定位修复' }).click()
    await expect(button(page, '检查并替换')).toBeVisible()
    await button(page, '关闭定位提示').click()
    await expect(button(page, '检查并替换')).toHaveCount(0)
    await page.getByRole('link', { name: '返回配图检查' }).click()
    await expect(page.getByLabel('搜索配图')).toHaveValue(title)
    await expect(filter).toHaveAttribute('aria-pressed', 'true')
    await expect(row(page, title)).toHaveCount(2)
    await page.getByLabel('搜索配图').fill('流程-19')
    await expect(row(page, title)).toContainText('第 20 行')
    const changed = lines.toReversed().join('\n')
    await save(changed)
    const link = row(page, title).getByRole('link', { name: '定位修复' })
    await expect(link).toHaveAttribute('href', new RegExp('/admin/write/' + id + '\\?picture=20&rev=\\d+$'))
    await link.click()
    await expect(page.getByText(/发布稿已变化/)).toBeVisible()
    await expect(page.getByLabel('正文', { exact: true })).toHaveValue(changed)
    await expect(button(page, '检查并替换')).toHaveCount(0)
    await checkWidth(page)
  })
})

test('慢外站可停止，停止后不再加载下一批或显示过期结果', async ({ page }) => {
  await withPost(page, async ({ title, save }) => {
    const paths = Array.from({ length: 8 }, (_, i) => '![慢图' + i + '](https://slow.invalid/' + i + '.jpg)')
    await save(['![待补](./one.png)', ...paths].join('\n'))
    const { promise, resolve } = Promise.withResolvers<void>()
    let requested = 0
    await page.route('https://slow.invalid/**', async route => {
      requested++
      await promise
      await route.fulfill({ status: 404 })
    })
    try {
      await page.goto(url)
      await page.getByLabel('搜索配图').fill(title)
      await page.getByRole('button', { name: /检查外站图片/ }).click()
      await expect.poll(() => requested).toBe(4)
      await expect(page.getByText(/浏览器已检查 0 \/ 8/)).toBeVisible()
      await button(page, '停止外站检查').click()
      await expect(row(page, '外站未检查')).toHaveCount(8)
    } finally {
      resolve()
    }
    await expect(row(page, '待补')).toContainText('本机或相对路径')
    await expect(row(page, '加载失败')).toHaveCount(0)
    expect(requested).toBe(4)
  })
})

test('图库路径去重后每批最多一百项，第二批失败时不把缺失的结果显示为正常', async ({ page }) => {
  const images = Array.from({ length: 101 }, (_, i) => ({
    line: i + 1, label: '图' + i, path: '/api/media/' + randomUUID() + '.png', kind: 'upload',
  }))
  const sources = [{ id: 'batches', title: '分批核对图片', version: 1, images: [...images, images[0]] }]
  await page.route('**' + api, route => route.fulfill({ json: { total: 1, sources } }))
  const sizes: number[] = []
  await page.route('**/api/admin/images/check', route => {
    sizes.push(route.request().postDataJSON().paths.length)
    return sizes.length === 2 ? route.fulfill({ status: 503 }) : route.continue()
  })
  await page.goto(url)
  await expect(page.getByRole('alert')).toContainText('配图检查未完成')
  await expect(page.locator('.references article')).toHaveCount(0)
  await button(page, '重新检查').click()
  await expect(row(page, '原图不存在')).toHaveCount(20)
  await expect(page.getByRole('button', { name: /^需修复/ })).toContainText('102')
  expect(sizes).toEqual([100, 1, 100, 1])
})
