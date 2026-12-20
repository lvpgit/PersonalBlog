import { expect, test, type Locator, type Page } from '@playwright/test'
import { checkWidth, signIn } from './studio'

const sample = [
  '## 查询流程', '查询的时间复杂度是 $O(\\log n)$。',
  '~~~mermaid\nflowchart LR\n  accTitle: 查询流程图\n  A[读者] --> B[服务端]\n  B --> C[(数据库)]\n~~~',
  '$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$', '> [!TIP]\n> 记录 **执行时间**，便于复查。',
].join('\n\n')

async function checkContent(prose: Locator) {
  await expect(prose.locator('.diagram.ready img')).toBeVisible()
  await expect(prose.locator('.formula .katex')).toHaveCount(2)
  await expect(prose.locator('.katex-display math')).toHaveCount(1)
  await expect(prose.locator('.markdown-alert-title')).toHaveText('技巧')
  await expect(prose.locator('.markdown-alert strong')).toHaveText('执行时间')
}

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error })
  await signIn(page)
})

test('the new tools format a selection, undo and render every diagram template in split view', async ({ page }) => {
  await page.goto('/admin/write/new')
  const field = page.getByLabel('正文', { exact: true })
  const proof = page.locator('.proof .prose')
  await field.fill('E=mc^2')
  await field.selectText()
  await page.getByLabel('插入公式').selectOption('inline')
  await expect(field).toHaveValue('$E=mc^2$')
  await field.press('Control+z')
  await expect(field).toHaveValue('E=mc^2')
  await field.selectText()
  await page.getByLabel('插入公式').selectOption('block')
  await click(page, '分屏')
  await expect(proof.locator('.katex-display')).toBeVisible()
  await field.fill('第一段\n第二段')
  await field.selectText()
  await page.getByLabel('插入提示块').selectOption('warning')
  await expect(proof.locator('.markdown-alert-warning')).toContainText('第二段')
  for (const kind of ['flowchart', 'sequence', 'architecture', 'er', 'class']) {
    await field.fill('')
    await page.getByLabel('插入 Mermaid 图表').selectOption(kind)
    await expect(proof.locator('.diagram.ready img')).toBeVisible()
    await expect(proof.locator('.diagram code')).toHaveText((await field.inputValue()).split('\n').slice(1, -1).join('\n'))
  }
  await field.fill(sample)
  await checkContent(proof)
  await click(page, '访客预览')
  await click(page, '手机')
  const frame = page.frameLocator('iframe[title="访客页面"]')
  await checkContent(frame.locator('.prose'))
  await expect(frame.locator('.share-actions')).toHaveCount(0)
})

test('syntax errors preserve the source and a later edit replaces stale preview content on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/admin/write/new')
  const field = page.getByLabel('正文', { exact: true })
  await field.fill('~~~mermaid\nflowchart TD\n  A[未闭合\n~~~\n\n$$\\frac{1}{$$\n\n> [!NOTE]\n> 保留说明')
  await click(page, '预览')
  const proof = page.locator('.proof .prose')
  await expect(proof.locator('.diagram.invalid pre')).toContainText('A[未闭合')
  await expect(proof.locator('.formula.invalid')).toContainText('\\frac')
  await expect(proof.locator('.markdown-alert-note')).toContainText('保留说明')
  await checkWidth(page)
  await click(page, '编辑')
  await field.fill(sample)
  await click(page, '预览')
  await checkContent(proof)
  await expect(proof.locator('.invalid')).toHaveCount(0)
  const zoom = proof.getByRole('button', { name: /放大查看/ })
  const width = Number(await zoom.locator('img').getAttribute('width'))
  expect(width).toBeGreaterThan(320)
  await zoom.click()
  const image = page.getByRole('dialog', { name: '查看大图' }).locator('img')
  await expect(image).toHaveJSProperty('width', width)
  await click(page, '适应宽度')
  await expect.poll(() => image.evaluate(el => el.clientWidth)).toBeLessThanOrEqual(320)
  await click(page, '原始尺寸')
  await expect(image).toHaveJSProperty('width', width)
  await page.keyboard.press('Escape')
  await checkWidth(page)
})

async function withArticle(page: Page, id: string, body: string, use: () => Promise<void>) {
  const headers = { 'X-CSRF-TOKEN': (await (await page.request.get('/api/session')).json()).csrfToken }
  const article = { id, title: '技术排版示例', body }
  const result = await page.request.put('/api/admin/articles', { headers, data: { article, publish: true } })
  await expect(result).toBeOK()
  const version = (await result.json()).changedAt
  try {
    await use()
  } finally {
    const removed = await page.request.post('/api/admin/articles/' + id + '/actions', {
      headers, data: { action: 'DELETE', version },
    })
    expect(removed.status()).toBe(204)
  }
}

test('published and historical articles render source, zoom, copy and search consistently', async ({ page, context }) => {
  const id = 'typesetting-example'
  await withArticle(page, id, sample, async () => {
    await page.goto('/articles/' + id)
    const prose = page.locator('.prose')
    await checkContent(prose)
    await prose.getByRole('button', { name: /放大查看/ }).click()
    await expect(page.getByRole('dialog', { name: '查看大图' })).toBeVisible()
    await page.keyboard.press('Escape')
    await click(page, '查看源码')
    const code = prose.locator('.diagram pre')
    await expect(code).toBeVisible()
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await click(page, '复制源码')
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied.replaceAll('\r\n', '\n')).toBe(await code.textContent())
    await click(page, '查看图表')
    await expect(code).toBeHidden()
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox').fill('查询流程图')
    await page.getByRole('option', { name: /技术排版示例/ }).click()
    await expect(code).toBeInViewport()
    await expect.poll(() => page.evaluate(() => CSS.highlights.get('article-match')?.values().next().value?.toString())).toBe('查询流程图')
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox').fill('frac')
    await page.getByRole('option', { name: /技术排版示例/ }).click()
    await expect.poll(() => page.evaluate(() => {
      const range = CSS.highlights.get('article-match')?.values().next().value as Range | undefined
      return range?.cloneContents().querySelector('.formula')?.tagName
    })).toBe('DIV')
    await expect(prose.locator('.katex-display')).toBeInViewport()
    await page.goto('/admin/write/' + id)
    await click(page, '历史版本')
    const history = page.getByRole('dialog', { name: '历史版本', exact: true })
    await checkContent(history.locator('.prose'))
  })
})

test('slow diagrams preserve the saved position or a newer scroll on a phone', async ({ page }) => {
  const id = 'typesetting-resume'
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(key => {
    localStorage.setItem(key, '47.25')
    const gate = Promise.withResolvers<void>()
    window.addEventListener('show-diagram', () => gate.resolve(), { once: true })
    const decode = HTMLImageElement.prototype.decode
    HTMLImageElement.prototype.decode = async function () {
      if (this.closest('.diagram')) await gate.promise
      await decode.call(this)
    }
  }, 'personal-blog:reading:' + id)

  const body = sample + '\n\n' + '核对本次查询的执行时间。\n\n'.repeat(50)
  await withArticle(page, id, body, async () => {
    for (const moved of [false, true]) {
      await page.goto('/articles/' + id)
      await expect(page.locator('.katex-display')).toBeVisible()
      await page.getByRole('button', { name: /继续上次阅读/ }).click()
      await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '47')
      const saved = await page.evaluate(scrolled => {
        if (scrolled) window.scrollBy(0, 185)
        const target = scrolled ? scrollY : null
        window.dispatchEvent(new Event('show-diagram'))
        return target
      }, moved)
      await expect(page.locator('.diagram.ready')).toBeVisible()
      await expect.poll(() => page.locator('.reading article').evaluate((el, target) => {
        const distance = el.getBoundingClientRect().bottom + scrollY - innerHeight + 24
        return Math.abs(scrollY - (target ?? distance * 0.4725))
      }, saved)).toBeLessThanOrEqual(1)
    }
  })
})
