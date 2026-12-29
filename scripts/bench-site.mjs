import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmdirSync, statSync, unlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const host = '127.0.0.1'
const local = port => 'http://' + host + ':' + port
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', windowsHide: true }).trim()

export async function freePort() {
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

// 每次运行都新建 MySQL、Redis 和随机凭据，Java 在空目录启动，不读取开发环境的 .env。
export async function withBackends(run, seeded = true) {
  const db = { MYSQL_DATABASE: 'blog_bench', MYSQL_USER: 'bench', MYSQL_PASSWORD: randomUUID(),
    MYSQL_ROOT_PASSWORD: randomUUID(), TZ: 'Asia/Shanghai' }
  const redis = { REDISCLI_AUTH: randomUUID() }
  const cwd = mkdtempSync(join(tmpdir(), 'blog-bench-'))
  const containers = []
  const servers = new Set()

  function container(port, vars, check, ...command) {
    const id = execFileSync('docker', ['run', '--pull=never', '--rm', '-d', '-p', host + '::' + port,
      '--health-cmd=' + check, '--health-interval=1s',
      ...Object.keys(vars).flatMap(key => ['-e', key]), ...command],
    { env: { ...process.env, ...vars }, windowsHide: true, encoding: 'utf8' }).trim()
    containers.push(id)
    return { id, port: docker('port', id, port + '/tcp').split(':').at(-1) }
  }

  function cleanup() {
    for (const server of servers) server.kill()
    if (containers.length) docker('stop', ...containers)
    rmdirSync(cwd)
  }
  process.once('exit', cleanup)
  try {
    const { port: mysqlPort, id: mysqlId } = container(3306, db, 'mysqladmin ping -h 127.0.0.1 --silent', 'mysql:8.0.46')
    const { port: redisPort, id: redisId } = container(6379, redis, 'redis-cli -e ping', 'redis:8.2.6',
      'sh', '-c', 'exec redis-server --requirepass "$REDISCLI_AUTH" --save ""')
    await waitFor(() => containers.every(id => docker('inspect', '-f', '{{.State.Health.Status}}', id) === 'healthy'),
      'MySQL / Redis')
    const login = { username: 'test_author', password: randomUUID() }
    const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TZ: db.TZ }
    function launch(executable, args, settings) {
      const server = spawn(executable, args, {
        cwd, stdio: 'inherit', windowsHide: true, env: { ...env, ...settings },
      })
      servers.add(server)
      server.once('exit', () => servers.delete(server))
      return server
    }
    async function start(label, ...options) {
      // 让系统直接分配并绑定两个端口，再读取 Spring Boot 写出的实际端口。
      const id = randomUUID()
      const java = launch('java', ['-jar', resolve('backend/target/blog.jar'), '--spring.main.banner-mode=off',
        '--spring.main.sources=org.springframework.boot.web.server.context.WebServerPortFileWriter',
        '--logging.level.root=ERROR', '--server.address=' + host, '--server.port=0',
        '--management.server.port=0', ...options], {
        PORTFILE: id + '.port',
        ...db, MYSQL_PORT: mysqlPort, REDIS_PORT: redisPort, REDIS_PASSWORD: redis.REDISCLI_AUTH,
        BLOG_ADMIN_USERNAME: login.username, BLOG_ADMIN_PASSWORD: login.password, BLOG_SEED_SAMPLES: String(seeded),
      })
      async function address(suffix) {
        const file = join(cwd, id + suffix + '.port')
        await waitFor(() => {
          if (java.exitCode !== null) throw Error(label + ' 启动失败')
          return statSync(file, { throwIfNoEntry: false })?.size
        }, label)
        const url = local(readFileSync(file, 'utf8').trim())
        unlinkSync(file)
        return url
      }
      const api = await address('')
      const waiting = await verifyStartup(api + '/api', seeded)
      console.log(label, '初始化期间 503 共', waiting, '次，就绪后 30/30')
      async function stop() {
        java.kill()
        await once(java, 'exit')
      }
      return { api, management: await address('-management'), stop }
    }
    const evalRedis = (script, ...keys) => docker('exec', redisId, 'redis-cli', '-e', '--raw',
      'EVAL', script, String(keys.length), ...keys)
    async function withPaused(service, check) {
      const id = { db: mysqlId, redis: redisId }[service]
      docker('pause', id)
      try {
        await check()
      } finally {
        docker('unpause', id)
      }
    }
    const mysql = sql => docker('exec', mysqlId, 'sh', '-c',
      'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql --default-character-set=utf8mb4 -u "$MYSQL_USER" -e "$1" "$MYSQL_DATABASE"',
      'mysql', sql)
    await run({ start, login, launch, evalRedis, withPaused, mysql })
  } finally {
    process.off('exit', cleanup)
    cleanup()
  }
}

export async function withBlog(run) {
  await withBackends(async ({ start, login, launch }) => {
    const { api, stop } = await start(run ? '空库带示例' : '空库不带示例')
    if (!run) {
      await stop()
      await start('已有库重启')
      return
    }
    const webPort = await freePort()
    launch(process.execPath, [resolve('.output/server/index.mjs')], {
      NITRO_HOST: host, NITRO_PORT: webPort, NODE_ENV: 'production', NUXT_API_BASE: api,
    })
    const url = local(webPort)
    await waitFor(async () => (await fetch(url + '/api/ready').catch(() => null))?.status === 204, 'Nuxt')
    await run(url, api, login)
  }, !!run)
}
