import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { crc32, deflateSync } from 'node:zlib'
import { author } from './bench-http.mjs'
import { round } from './capacity-stats.mjs'

// 512×256 灰度 PNG，真实上传并按原始字节核对，避免依赖作者的图片。
function testPng() {
  function chunk(type, bytes) {
    const block = Buffer.alloc(bytes.length + 12)
    block.writeUInt32BE(bytes.length)
    block.write(type, 4)
    bytes.copy(block, 8)
    block.writeUInt32BE(crc32(block.subarray(4, -4)), block.length - 4)
    return block
  }
  const pixels = randomBytes(513 * 256)
  for (let i = 0; i < pixels.length; i += 513) pixels[i] = 0
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.from('00000200000001000800000000', 'hex')),
    chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))])
}

export function summary(results, seconds) {
  const times = results.filter(r => r.status === 200).map(r => r.ms).sort((a, b) => a - b)
  const pct = p => times.length ? round(times[Math.ceil(times.length * p) - 1]) : null
  const codes = Object.entries(Object.groupBy(results, r => r.status)).map(([k, v]) => [k, v.length])
  return { count: results.length, codes: Object.fromEntries(codes), okPerSec: round(times.length / seconds),
    p50: pct(0.5), p95: pct(0.95), p99: pct(0.99) }
}

async function request(base, [route, path, marker]) {
  const start = performance.now()
  let status
  try {
    const res = await fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(10_000) })
    status = res.status
    const body = Buffer.from(await res.arrayBuffer())
    if (status === 200) {
      const valid = Buffer.isBuffer(marker) ? body.equals(marker) : body.includes(marker)
      if (!valid || body.includes('CAPACITY-DRAFT')) status = 'invalid'
    }
  } catch (error) {
    status = error.cause?.code ?? error.name
  }
  return { route, status, ms: performance.now() - start }
}

// 关闭间隔时，每个客户端收到完整响应后立即发下一次。限速场景按计划错开发起请求。
async function readLoad(base, routes, concurrent, seconds, interval = 0) {
  const results = []
  const start = performance.now()
  let index = 0
  async function reader() {
    while (true) {
      const i = index++
      const planned = interval ? start + i * interval : performance.now()
      if (planned >= start + seconds * 1000) break
      if (interval) await delay(Math.max(0, planned - performance.now()))
      results.push(await request(base, routes(i)))
    }
  }
  await Promise.all(Array.from({ length: concurrent }, reader))
  const elapsed = (performance.now() - start) / 1000
  const routesByName = Object.entries(Object.groupBy(results, r => r.route))
  return { requests: summary(results, elapsed),
    routes: Object.fromEntries(routesByName.map(([k, rows]) => [k, summary(rows, elapsed)])) }
}

export async function exercise(base, login, seconds, phase) {
  const writer = await author(base, login)
  const image = testPng()
  try {
    const upload = await writer.upload({ name: 'diagram.png', mimeType: 'image/png', buffer: image })
    assert.equal(upload.status(), 200)
    const { url } = await upload.json()
    const section = '## 接口的执行过程\n\n' + '记录查询耗时、会话状态及连接池的变化。'.repeat(14)
      + '\n\n```sql\nSELECT id, title FROM article ORDER BY id;\n```\n\n'
    const post = n => ({ id: 'capacity-' + n, title: '存储实践 ' + n, tags: ['Java', 'MySQL'],
      body: (n % 5 ? '调试记录' : '事务隔离') + '\n\n' + section.repeat(4) + '![示意图](' + url + ')' })
    async function save(article, publish, version) {
      const res = await writer.put('admin/articles', { article, publish, version })
      assert.equal(res.status(), 200)
      const { changedAt } = await res.json()
      await res.dispose()
      return changedAt
    }
    let version
    for (let i = 1; i <= 200; i++) version = await save(post(i), true)
    assert.equal((await writer.read('feed')).total, 200)

    const page = i => {
      const n = i % 199 + 1
      return ['article', '/articles/capacity-' + n, '存储实践 ' + n]
    }
    const routes = i => [
      ['home', '/', 'href="/articles/'], page(i),
      ['search', '/api/feed?q=' + encodeURIComponent('事务 隔离'), '"total":40,'],
      page(i), ['image', url, image],
    ][i % 5]
    const warm = await readLoad(base, routes, 10, Math.min(15, seconds))
    assert.equal(warm.requests.codes[200], warm.requests.count, JSON.stringify(warm.routes))
    await phase('idle', () => delay(10_000))

    for (const n of [10, 30, 50, 50, 30, 10]) {
      await phase('load-' + n, () => readLoad(base, routes, n, seconds))
    }

    const window = seconds * 2
    const paced = () => readLoad(base, routes, 50, window, 100)
    let published = post(200)
    const currentTitle = async () => {
      const res = await fetch(base + '/api/articles/' + published.id)
      assert.equal(res.status, 200)
      return (await res.json()).title
    }
    async function writing() {
      const writes = []
      const start = performance.now()
      for (let i = 0; i < window; i += 5) {
        await delay(Math.max(0, start + i * 1000 - performance.now()))
        const draft = { ...published, title: 'CAPACITY-DRAFT ' + i }
        const before = performance.now()
        version = await save(draft, false, version)
        const draftMs = performance.now() - before
        assert.equal(await currentTitle(), published.title)
        published = { ...published, title: '发布修订 ' + i }
        const at = performance.now()
        version = await save(published, true, version)
        const publishMs = performance.now() - at
        assert.equal(await currentTitle(), published.title)
        writes.push({ draftMs: round(draftMs), publishMs: round(publishMs) })
      }
      return writes
    }

    async function mixed(reading) {
      const [reads, writes] = await Promise.all([reading, writing()])
      return { ...reads, writes }
    }
    await phase('paced', paced)
    await phase('mixed', () => mixed(paced()))
    await phase('mixed-50', () => mixed(readLoad(base, routes, 50, window)))
  } finally {
    await writer.close()
  }
}

// 只计算连续失败的最长时段，两个中断间成功的请求不计入。
export function longestGap(checks) {
  let first
  let ms = 0
  for (const { at, status } of checks) {
    if (status !== 200) first ??= at
    else if (first !== undefined) {
      ms = Math.max(ms, at - first)
      first = undefined
    }
  }
  return round(ms / 1000)
}

// 每 250 ms 从站外探测首页。超时或非 200 都计为中断，不用容器状态代替实际请求。
export async function probeRelease(base, release) {
  const start = performance.now()
  const checks = []
  const probe = () => {
    const at = performance.now() - start
    checks.push(request(base, ['home', '/', 'href="/articles/']).then(r => ({ ...r, at })))
  }
  const timer = setInterval(probe, 250)
  try {
    await release()
  } finally {
    clearInterval(timer)
  }
  probe()
  const results = await Promise.all(checks)
  assert.equal(results.at(-1).status, 200, '发布后未恢复首页访问')
  const gapSeconds = longestGap(results)
  return { requests: summary(results, (performance.now() - start) / 1000), gapSeconds }
}
