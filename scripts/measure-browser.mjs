import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { withBlog } from './bench-site.mjs'

const routes = ['/', '/articles/build-a-search-engine', '/about', '/projects/needle']

async function visit(page, url) {
  const response = await page.goto(url, { waitUntil: 'load' })
  assert.equal(response.status(), 200)
  await page.locator('.search-button:enabled').waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => window.lastPaint > 0)
  return page.evaluate(() => {
    const resources = performance.getEntriesByType('resource')
    const nav = performance.getEntriesByType('navigation')[0]
    const total = entries => Math.round(entries.reduce((sum, entry) => sum + entry.transferSize, 0) / 1024)
    const kb = extension => total(resources.filter(entry => new URL(entry.name).pathname.endsWith(extension)))
    return {
      总计KiB: total([nav, ...resources]), 字体: kb('.woff2'), 脚本: kb('.js'), 样式: kb('.css'), 插画: kb('.webp'),
      FCP毫秒: Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
      LCP毫秒: Math.round(window.lastPaint),
    }
  })
}

async function sample(browser, url, limited) {
  const context = await browser.newContext({
    viewport: limited ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    reducedMotion: 'reduce', locale: 'zh-CN',
  })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.url())
    })
    if (limited) {
      const session = await context.newCDPSession(page)
      await session.send('Network.enable')
      await session.send('Network.emulateNetworkConditions', {
        offline: false, latency: 40, downloadThroughput: 1_250_000, uploadThroughput: 625_000, connectionType: 'cellular4g',
      })
    }
    await page.addInitScript(() => {
      performance.setResourceTimingBufferSize(1500)
      new PerformanceObserver(entries => {
        window.lastPaint = entries.getEntries().at(-1).startTime
      }).observe({ type: 'largest-contentful-paint', buffered: true })
    })
    const first = await visit(page, url)
    await page.goto('about:blank')
    const repeat = await visit(page, url)
    assert.deepEqual(errors, [])
    return { 首访: first, 再访: repeat }
  } finally {
    await context.close()
  }
}

await withBlog(async url => {
  const channel = process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined)
  const browser = await chromium.launch({ channel })
  try {
    console.log('浏览器', browser.version(), '各项取 3 轮中位数，资源按浏览器 transferSize 估算')
    for (const path of routes) {
      const response = await fetch(url + path)
      assert.equal(response.status, 200)
      await response.arrayBuffer()
    }
    for (const limited of [false, true]) {
      const results = []
      for (const path of limited ? routes.slice(0, 2) : routes) {
        const runs = []
        for (let i = 0; i < 3; i++) runs.push(await sample(browser, url + path, limited))
        for (const state of ['首访', '再访']) {
          const row = { 页面: path, 访问: state }
          for (const key of Object.keys(runs[0][state])) {
            row[key] = runs.map(run => run[state][key]).sort((a, b) => a - b)[1]
          }
          results.push(row)
        }
      }
      console.log(limited ? '窄屏模拟 390×844，下行 10 Mbps，上行 5 Mbps，延迟 40 ms' : '本机桌面 1440×900')
      console.table(results)
    }
  } finally {
    await browser.close()
  }
})
