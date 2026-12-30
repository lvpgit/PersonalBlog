import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs, promisify } from 'node:util'
import { parse } from 'yaml'
import { cleanReleaseImages, releaseCopy, testSite } from './test-compose.mjs'
import { measureBuild, monitor, resources, round } from './capacity-stats.mjs'
import { exercise, probeRelease } from './capacity-load.mjs'

const execute = promisify(execFile)
const { values } = parseArgs({ options: {
  gib: { type: 'string' }, cpus: { type: 'string', default: '0,1' }, seconds: { type: 'string', default: '30' },
} })
const { cpus } = values
const seconds = Number(values.seconds)
assert.match(cpus, /^\d+,\d+$/)
assert.equal(new Set(cpus.split(',').map(Number)).size, 2, '请指定两个不同的逻辑核')
assert.ok(Number.isInteger(seconds) && seconds >= 5, '每档至少 5 秒')

// 给系统及 Docker 留出 1/4 内存。限制是五个服务各自的上限，不允许用交换空间补足。
function configure(cwd, gib) {
  const path = join(cwd, 'compose.docker.yaml')
  const spec = parse(readFileSync(path, 'utf8'))
  const limits = { mysql: 576, backend: 512, frontend: 320, nginx: 80, redis: 48 }
  for (const service of Object.keys(limits)) {
    limits[service] *= gib / 2
    const memory = limits[service] + 'm'
    Object.assign(spec.services[service], { mem_limit: memory, memswap_limit: memory, cpuset: cpus })
  }
  writeFileSync(path, JSON.stringify(spec))
  return limits
}

async function benchmark(gib) {
  const { template, env, files, login } = await testSite(true)
  const project = 'personal-blog-check-' + randomUUID()
  const cwd = releaseCopy(template)
  const limits = configure(cwd, gib)
  const base = 'https://localhost:' + env.BLOG_HTTPS_PORT
  Object.assign(env, { COMPOSE_PROJECT_NAME: project, BUILDKIT_PROGRESS: 'plain',
    BLOG_REQUEST_RATE: '20', BLOG_REQUEST_BURST: '40' })
  const options = { cwd, env, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
  const stack = ['compose', '-p', project, '--env-file', template, ...files]
  const compose = async (...args) => (await execute('docker', [...stack, ...args], options)).stdout.trim()
  const up = (...args) => compose('up', '-d', '--wait', '--wait-timeout', '240', ...args)
  async function verify() {
    const ids = (await compose('ps', '-q')).split(/\s+/)
    assert.equal(ids.length, 5)
    const format = '{{index .Config.Labels "com.docker.compose.service"}} {{.HostConfig.CpusetCpus}} {{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.RestartCount}} {{.State.Health.Status}}'
    const { stdout } = await execute('docker', ['inspect', '--format', format, ...ids], options)
    for (const row of stdout.trim().split(/\r?\n/)) {
      const [name, ...data] = row.split(' ')
      const bytes = String(limits[name] * 1024 * 1024)
      assert.deepEqual(data, [cpus, bytes, bytes, '0', 'healthy'], name)
    }
  }

  const { samples, capture, stop } = monitor(project)
  const result = { gib, cpus, limits, seconds, phases: [] }
  async function phase(name, test) {
    const first = samples.length
    const start = performance.now()
    const data = await test()
    const metrics = resources(samples.slice(first))
    const duration = round((performance.now() - start) / 1000)
    const row = { name, duration, ...data, ...metrics }
    result.phases.push(row)
    const requests = row.requests
    const timing = requests ? `${requests.okPerSec} req/s  P95 ${requests.p95} ms  ${JSON.stringify(requests.codes)}` : ''
    console.log(gib + ' GiB', name, duration + 's', metrics.peakMiB + ' MiB', timing)
    if (row.compile) console.log('编译时', row.compile.peakMiB, 'MiB，编译后', row.afterCompile.peakMiB,
      'MiB，最长连续中断', row.gapSeconds, '秒')
    for (const service of Object.keys(limits)) assert.ok(metrics.services[service], name + ' 缺少采样 ' + service)
    return row
  }

  // 中断时也要先关闭本次站点，再由退出回调清除临时证书与副本。
  function cleanup() {
    stop()
    execFileSync('docker', [...stack, 'down', '--volumes', '--rmi', 'local'], options)
    cleanReleaseImages(project)
  }
  const cancel = () => process.exit(130)
  process.prependOnceListener('exit', cleanup)
  process.once('SIGINT', cancel)
  process.once('SIGTERM', cancel)
  try {
    console.log('临时 HTTPS 站点启动中', gib, 'GiB，CPU', cpus, limits)
    await phase('startup', async () => { await up('--build'); await verify() })
    // 同一来源的默认限流单独计数。随后只在本次压测的临时项目提高阈值。
    const burst = await Promise.all(Array.from({ length: 60 }, async () => {
      const res = await fetch(base + '/api/feed', { headers: { connection: 'close' } })
      await res.arrayBuffer()
      return res.status
    }))
    result.defaultRate = Object.fromEntries(Object.entries(Object.groupBy(burst, s => s)).map(([k, v]) => [k, v.length]))
    console.log('默认单 IP 限流，60 次突发请求', result.defaultRate)
    Object.assign(env, { BLOG_REQUEST_RATE: '1000', BLOG_REQUEST_BURST: '200' })
    await up('--no-deps', 'nginx')
    await verify()
    await exercise(base, login, seconds, phase)
    await verify()
    measureBuild(cwd, cpus, project)
    const release = await phase('release', () => probeRelease(base, async () => {
      const { stdout, stderr } = await execute(process.execPath,
        ['scripts/release.mjs', 'release', 'prod', 'capacity', '--env-file', template], options)
      assert.ok(stdout.includes('发布成功'))
      for (const line of (stdout + '\n' + stderr).split(/\r?\n/)) capture(line)
    }))
    for (const name of ['javaBuild', 'nuxtBuild', 'schemaCheck']) assert.ok(release.services[name], '缺少采样 ' + name)
    await verify()
    await phase('recovered', () => delay(5000))
    assert.equal((await (await fetch(base + '/api/feed')).json()).total, 200)
    assert.ok(samples.every(s => s.kills === 0), '检测到内存不足导致的进程终止')
    const dir = join('.local', 'capacity')
    mkdirSync(dir, { recursive: true })
    const output = join(dir, Date.now() + '-' + gib + 'g.json')
    writeFileSync(output, JSON.stringify(result, null, 2) + '\n')
    console.log('结果已写入', output)
  } finally {
    process.off('SIGINT', cancel)
    process.off('SIGTERM', cancel)
    process.off('exit', cleanup)
    cleanup()
  }
}

const budgets = values.gib ? [Number(values.gib)] : [2, 4]
for (const gib of budgets) {
  assert.ok([2, 4].includes(gib), '资源预算仅支持 2 或 4 GiB')
  await benchmark(gib)
}
