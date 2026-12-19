import assert from 'node:assert/strict'
import { Agent, get } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { request } from '@playwright/test'
import { withBlog } from './bench-site.mjs'

const sample = 'build-a-search-engine'
const pages = [
  ['/', 'id="lead-title"'], ['/about', '教育背景'], ['/articles', 'class="tools"'],
  ['/articles/' + sample, 'id="section-1"'], ['/projects/needle', 'id="structure"'],
]

async function measure(base, paths, concurrency, count, warmup, interval = 0) {
  const agent = new Agent({ keepAlive: true, maxSockets: concurrency, maxFreeSockets: concurrency })
  const run = async i => {
    const [path, marker] = paths[i % paths.length]
    const start = performance.now()
    const body = await new Promise((resolve, reject) => {
      get(base + path, { agent, timeout: 10000 }, res => {
        let html = ''
        res.setEncoding('utf8')
        res.on('data', part => { html += part })
        res.on('error', reject)
        res.on('end', () => res.statusCode === 200 ? resolve(html) : reject(Error(path + ' ' + res.statusCode)))
      }).on('timeout', function () { this.destroy(Error('请求超时')) }).on('error', reject)
    })
    assert.ok(body.includes(marker), path)
    return performance.now() - start
  }
  const parallel = task => Promise.all(Array.from({ length: concurrency }, (_, i) => task(i)))
  try {
    for (let i = 0; i < warmup; i++) await parallel(run)
    const start = performance.now()
    const times = []
    let index = 0
    await parallel(async () => {
      while (index < count) {
        const i = index++
        if (interval) {
          const wait = start + i * interval - performance.now()
          if (wait > 0) await delay(wait)
        }
        times[i] = await run(i)
      }
    })
    const rps = count * 1000 / (performance.now() - start)
    const latency = values => {
      const sorted = values.toSorted((a, b) => a - b)
      const pct = n => sorted[Math.ceil(n * values.length / 100) - 1].toFixed(1)
      return `P50 ${pct(50)} ms  P95 ${pct(95)} ms`
    }
    console.log(interval ? '每秒 5 次' : '并发 ' + concurrency, '成功', times.length, latency(times), '每秒', rps.toFixed(1))
    paths.forEach(([path], route) => {
      const samples = times.filter((_, i) => i % paths.length === route)
      console.log(' ', path, samples.length, latency(samples))
    })
  } finally {
    agent.destroy()
  }
}

async function author(base, login) {
  const client = await request.newContext({ baseURL: base + '/api/' })
  const read = async path => (await client.get(path, { failOnStatusCode: true })).json()
  const token = async () => ({ 'X-CSRF-TOKEN': (await read('session')).csrfToken })
  const result = await client.post('login', { form: login, headers: await token() })
  assert.equal(result.status(), 204)
  const headers = await token()
  return { read, put: (path, data) => client.put(path, { data, headers }), close: () => client.dispose() }
}

async function checkEdits(base, editors) {
  const [a, b] = editors
  const path = 'admin/articles/' + sample
  const original = (await a.read(path)).published
  async function race(path, data) {
    const responses = await Promise.all(editors.map((author, i) => author.put(path, data(i))))
    const codes = responses.map(r => r.status())
    assert.deepEqual(codes.toSorted(), [200, 409])
    return codes.indexOf(200)
  }
  for (let i = 0; i < 12; i++) {
    const { changedAt } = await a.read(path)
    const title = j => '草稿-' + i + '-' + j
    const [winner] = await Promise.all([
      race('admin/articles', j => ({ article: { ...original, title: title(j) }, version: changedAt, publish: false })),
      ...Array.from({ length: 5 }, async () => {
        const post = await (await fetch(base + '/api/articles/' + sample)).json()
        assert.equal(post.title, original.title)
        assert.equal(post.body, original.body)
      }),
    ])
    assert.equal((await b.read(path)).draft.title, title(winner))
  }
  for (let i = 0; i < 8; i++) {
    const { revision } = await a.read('admin/portfolio')
    const name = j => '作者-' + i + '-' + j
    const winner = await race('admin/profile', j => ({ profile: { name: name(j) }, revision }))
    const site = await b.read('admin/portfolio')
    assert.equal(site.revision, revision + 1)
    assert.equal(site.profile.name, name(winner))
  }
  console.log('12 轮文章、8 轮资料竞争写入及 60 次访客读取均通过')
}

await withBlog()
await withBlog(async (url, api, login) => {
  async function sizes() {
    const bytes = await Promise.all(pages.map(async ([path]) => (await (await fetch(url + path)).arrayBuffer()).byteLength))
    console.log('首页、关于、列表、文章、项目 HTML 字节数', bytes)
  }
  console.log('8 篇文章，先预热 120 次')
  await sizes()
  await measure(url, pages, 5, 120, 2)
  for (const n of [10, 20, 50, 50, 20, 10]) await measure(url, pages, n, 500, 1)

  const editors = await Promise.all([author(url, login), author(url, login)])
  const [writer] = editors
  const posts = await writer.read('articles')
  assert.equal(posts.length, 8)
  const samples = await Promise.all(posts.map(post => writer.read('articles/' + post.id)))
  for (let i = 0; i < 192; i++) {
    const { title, summary, tags, body } = samples[i % samples.length]
    const article = { id: 'trial-post-' + i, title: '样例 ' + (i + 1) + ' · ' + title, summary, tags, body }
    const result = await writer.put('admin/articles', { article, publish: true })
    assert.equal(result.status(), 200)
    await result.dispose()
  }
  assert.equal((await writer.read('feed')).total, 200)
  console.log('200 篇文章')
  await sizes()
  for (const n of [20, 20, 50]) await measure(url, pages, n, 500, 2)
  await measure(url, pages, 5, 100, 1, 200)
  console.log('200 篇文章，直连 Java 的公开查询')
  await measure(api, [['/api/portfolio', '"projects"'], ['/api/feed', '"items"'],
    ['/api/articles/' + sample, '"body"'], ['/api/projects/needle', '"records"']], 20, 500, 2)
  await checkEdits(url, editors)
  await Promise.all(editors.map(editor => editor.close()))
})
