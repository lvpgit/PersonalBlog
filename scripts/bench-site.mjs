import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const host = '127.0.0.1'
const local = port => 'http://' + host + ':' + port
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', windowsHide: true }).trim()

async function freePort() {
  const server = createServer().listen(0, host)
  await once(server, 'listening')
  const { port } = server.address()
  server.close()
  return port
}

async function waitFor(check, name) {
  const end = Date.now() + 90_000
  while (!await check()) {
    if (Date.now() > end) throw Error(name + ' 启动超时')
    await delay(100)
  }
}

// 初始化期间直连业务接口，允许尚未监听或 503。返回 200 时必须已有完整站点。
async function verifyStartup(api, seeded) {
  let waiting = 0
  function verify(site) {
    assert.ok(site.site)
    assert.equal(site.projects.length, seeded ? 3 : 0)
    assert.equal(site.revision, 0)
    assert.equal(site.profile, null)
    assert.equal('sampleProfile' in site, seeded)
  }
  await waitFor(async () => {
    const result = await fetch(api + '/portfolio').catch(() => null)
    if (!result) return false
    if (result.status === 503) waiting++
    else {
      assert.equal(result.status, 200)
      verify(await result.json())
    }
    return (await fetch(api + '/ready')).status === 204
  }, 'Java')
  await Promise.all(Array.from({ length: 30 }, async () => {
    const result = await fetch(api + '/portfolio')
    assert.equal(result.status, 200)
    verify(await result.json())
  }))
  assert.equal((await (await fetch(api + '/feed')).json()).total, seeded ? 8 : 0)
  return waiting
}

// 只允许新建的临时实例。随机端口和账号，子进程不读取工作区的 .env。
export async function withBlog(run) {
  const db = { MYSQL_DATABASE: 'blog_bench', MYSQL_USER: 'bench', MYSQL_PASSWORD: randomUUID(),
    MYSQL_ROOT_PASSWORD: randomUUID(), TZ: 'Asia/Shanghai' }
  const id = execFileSync('docker', ['run', '--pull=never', '--rm', '-d', '-p', host + '::3306',
    '--health-cmd=mysqladmin ping -h 127.0.0.1 --silent', '--health-interval=1s',
    ...Object.keys(db).flatMap(key => ['-e', key]), 'mysql:8.0.46'],
  { env: { ...process.env, ...db }, windowsHide: true, encoding: 'utf8' }).trim()
  const cwd = mkdtempSync(join(tmpdir(), 'blog-bench-'))
  let java, web
  function cleanup() {
    web?.kill()
    java?.kill()
    docker('stop', id)
    rmdirSync(cwd)
  }
  process.once('exit', cleanup)
  try {
    await waitFor(() => docker('inspect', '-f', '{{.State.Health.Status}}', id) === 'healthy', 'MySQL')
    const port = docker('port', id, '3306/tcp').split(':').at(-1)
    const login = { username: 'test_author', password: randomUUID() }
    const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TZ: db.TZ }
    async function start(label) {
      const apiPort = await freePort()
      java = spawn('java', ['-jar', resolve('backend/target/blog.jar'), '--spring.main.banner-mode=off',
        '--logging.level.root=ERROR', '--server.address=' + host, '--server.port=' + apiPort], {
        cwd, stdio: 'inherit', windowsHide: true, env: { ...env, ...db, MYSQL_PORT: port,
          BLOG_ADMIN_USERNAME: login.username, BLOG_ADMIN_PASSWORD: login.password, BLOG_SEED_SAMPLES: String(!!run) },
      })
      const waiting = await verifyStartup(local(apiPort) + '/api', !!run)
      console.log(label, '初始化期间 503 共', waiting, '次，就绪后 30/30')
      return local(apiPort)
    }
    const api = await start(run ? '空库带示例' : '空库不带示例')
    if (!run) {
      java.kill()
      await once(java, 'exit')
      await start('已有库重启')
      return
    }
    const webPort = await freePort()
    web = spawn(process.execPath, [resolve('.output/server/index.mjs')], {
      cwd, stdio: 'inherit', windowsHide: true, env: { ...env, NITRO_HOST: host, NITRO_PORT: webPort,
        NODE_ENV: 'production', NUXT_API_BASE: api },
    })
    const url = local(webPort)
    await waitFor(async () => (await fetch(url + '/api/ready').catch(() => null))?.status === 204, 'Nuxt')
    await run(url, api, login)
  } finally {
    process.off('exit', cleanup)
    cleanup()
  }
}
