import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { withBackends } from './bench-site.mjs'

await withBackends(async ({ start, withPaused }) => {
  // 故障演练只保留应用侧的异常摘要。超时设置仅对临时进程生效。
  const { api, management } = await start('运行监测', '--logging.level.org.apache.catalina=OFF',
    '--spring.datasource.hikari.connection-timeout=2500',
    '--spring.datasource.hikari.validation-timeout=1200', '--spring.datasource.hikari.data-source-properties.socketTimeout=3000')
  const get = url => fetch(url, { signal: AbortSignal.timeout(15_000) })
  const read = path => get(management + '/actuator/' + path)
  const monitor = route => spawnSync(process.execPath, ['scripts/monitor.mjs', route], {
    env: { ...process.env, BLOG_MANAGEMENT_PORT: new URL(management).port },
    encoding: 'utf8', windowsHide: true, timeout: 20_000,
  })

  assert.equal((await get(api + '/actuator/metrics')).status, 401)
  assert.equal((await get(api + '/error')).status, 401)
  assert.equal((await get(management + '/api/portfolio')).status, 404)
  for (const path of ['env', 'configprops', 'mappings', 'loggers']) {
    assert.ok([401, 404].includes((await read(path)).status))
  }
  const health = await (await read('health')).json()
  for (const name of ['db', 'redis']) assert.deepEqual(health.components[name], { status: 'UP' })
  const article = await get(api + '/api/articles/missing-probe?q=sample-query')
  assert.equal(article.status, 404)
  const metrics = async () => (await read('metrics/http.server.requests')).json()
  const count = data => data.measurements.find(item => item.statistic === 'COUNT').value
  const requests = await metrics()
  assert.doesNotMatch(JSON.stringify(requests), /missing-probe|sample-query/)
  const result = monitor('/api/articles/{id}')
  assert.equal(result.status, 0)
  assert.match(result.stdout, /4xx 1 +5xx 0 +服务端错误率 0\.00%/)
  assert.equal(count(await metrics()), count(requests))
  console.log('管理端口隔离、依赖状态、路由模板和监测命令通过')

  const projects = '/api/feed/projects'
  assert.equal((await get(api + projects)).status, 200)
  for (const [service, path] of [['redis', '/api/session'], ['db', projects]]) {
    await withPaused(service, async () => {
      const [ready, live] = await Promise.all([read('health/readiness'), read('health/liveness')])
      assert.equal(ready.status, 503)
      assert.equal((await ready.json()).components[service].status, 'DOWN')
      assert.equal(live.status, 200)
      const response = await get(api + path)
      assert.equal(response.status, 500)
      assert.ok(response.headers.get('x-request-id'))
      assert.doesNotMatch(await response.text(), /SQLException|org\.springframework|jdbc:mysql|RedisCommand|io\.lettuce/)
    })
    for (let i = 0; i < 10 && !(await read('health/readiness')).ok; i++) await delay(300)
    assert.equal((await read('health/readiness')).status, 200)
    console.log(service + ' 暂停、故障响应与恢复检查通过')
  }
  const feed = monitor(projects)
  assert.equal(feed.status, 0)
  assert.match(feed.stdout, /4xx 0 +5xx 1 +服务端错误率 50\.00%/)
  console.log('5xx 计数与服务端错误率检查通过')
})
