import assert from 'node:assert/strict'
import { Agent, get } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { request } from '@playwright/test'

export async function author(base, login) {
  const client = await request.newContext({ baseURL: base + '/api/' })
  const read = async path => (await client.get(path, { failOnStatusCode: true })).json()
  const token = async () => ({ 'X-CSRF-TOKEN': (await read('session')).csrfToken })
  const result = await client.post('login', { form: login, headers: await token() })
  assert.equal(result.status(), 204)
  const headers = await token()
  const { cookies } = await client.storageState()
  const cookie = cookies.map(c => c.name + '=' + c.value).join('; ')
  return {
    read, cookie, cookies,
    put: (path, data) => client.put(path, { data, headers }),
    upload: file => client.post('admin/images', { multipart: { file }, headers }),
    close: () => client.dispose(),
  }
}

export async function measure(base, paths, concurrency, count, warmup, interval = 0, headers) {
  const bytes = []
  const agent = new Agent({ keepAlive: true, maxSockets: concurrency, maxFreeSockets: concurrency })
  const run = async i => {
    const [path, marker] = paths[i % paths.length]
    const start = performance.now()
    const body = await new Promise((resolve, reject) => {
      get(base + path, { agent, headers, timeout: 10000 }, res => {
        let html = ''
        res.setEncoding('utf8')
        res.on('data', part => { html += part })
        res.on('error', reject)
        res.on('end', () => res.statusCode === 200 ? resolve(html) : reject(Error(path + ' ' + res.statusCode)))
      }).on('timeout', function () { this.destroy(Error('请求超时')) }).on('error', reject)
    })
    assert.ok(body.includes(marker), path)
    bytes[i % paths.length] ??= Buffer.byteLength(body)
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
      console.log(' ', path, samples.length, latency(samples), bytes[route], 'B')
    })
  } finally {
    agent.destroy()
  }
}
