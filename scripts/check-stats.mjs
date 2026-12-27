import assert from 'node:assert/strict'
import { author } from './bench-http.mjs'
import { withBackends } from './bench-site.mjs'

await withBackends(async ({ start, login, evalRedis }) => {
  const a = await start('统计 A', '--blog.stats-enabled=true')
  const b = await start('统计 B', '--blog.stats-enabled=true')
  const writer = await author(a.api, login)
  const report = () => writer.read('admin/stats')
  const article = '/articles/build-a-search-engine'
  const visitor = 'a'.repeat(32)

  async function view(api, path, id = visitor) {
    const res = await fetch(api + '/api/views', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, visitor: id }),
    })
    assert.equal(res.status, 204)
    assert.equal(res.headers.get('set-cookie'), null)
    return res.headers.get('x-visitor-day')
  }

  try {
    const today = (await report()).days.at(-1)
    assert.equal(today.visitors, 0)
    const key = 'personal-blog:uv:' + today.date + ':' + visitor
    const ttl = () => Number(evalRedis("return redis.call('PTTL', KEYS[1])", key))
    assert.equal(await view(a.api, '/articles/missing'), null)
    assert.equal(ttl(), -2)
    const dates = await Promise.all(Array.from({ length: 40 }, (_, i) => view(i % 2 ? a.api : b.api, i % 3 ? article : '/about')))
    assert.ok(dates.every(date => date === today.date))
    const first = await report()
    assert.equal(first.total, 40)
    assert.equal(first.days.at(-1).visitors, 1)
    assert.equal(first.articles[0].views, 26)
    const midnight = Date.parse(today.date + 'T00:00:00+08:00') + 86_400_000
    assert.ok(Math.abs(Date.now() + ttl() - midnight) < 3000)
    console.log('同一访客跨实例并发访问 40 次，UV 为 1，去重标记在北京时间午夜到期')

    await Promise.all(Array.from({ length: 16 }, (_, i) => {
      const id = i.toString(16).padStart(32, '0')
      return Promise.all([view(a.api, article, id), view(b.api, '/archive', id)])
    }))
    await b.stop()
    const restarted = await start('重启统计 B', '--blog.stats-enabled=true')
    await view(restarted.api, article)
    const after = await report()
    assert.equal(after.total, 73)
    assert.equal(after.days.at(-1).visitors, 17)
    assert.equal(after.articles[0].views, 43)
    const page = await writer.read('admin/articles?q=build-a-search-engine')
    assert.equal(page.items[0].published.views, 43)
    const sorted = async sort => (await writer.read('admin/articles?sort=' + sort)).items
    const popular = await sorted('views')
    assert.equal(popular[0].published.id, page.items[0].published.id)
    assert.equal(popular[0].published.views, 43)
    assert.equal(popular[1].published.views, 0)
    const datesByPost = (await sorted('published')).map(item => item.published.date)
    assert.deepEqual(datesByPost, [...datesByPost].sort().reverse())
    const changes = (await sorted('old')).map(item => item.changedAt)
    assert.deepEqual(changes, [...changes].sort((a, b) => a - b))
    console.log('多访客并发及后端重启后，PV、UV、排行、文章累计数和管理列表排序均正确')
  } finally {
    await writer.close()
  }
})
