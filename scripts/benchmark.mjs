import assert from 'node:assert/strict'
import { request } from '@playwright/test'
import { measure } from './bench-http.mjs'
import { withBlog } from './bench-site.mjs'

const sample = 'build-a-search-engine'
const pages = [
  ['/', 'id="lead-title"'], ['/about', '教育背景'], ['/articles', 'class="tools"'],
  ['/articles/' + sample, 'id="section-1"'], ['/projects/needle', 'id="structure"'],
]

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
