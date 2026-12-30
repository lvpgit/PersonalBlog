import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import {
  cpSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, rmSync, unlinkSync, unwatchFile, watchFile, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { testGif } from '../tests/studio.ts'
import { author } from './bench-http.mjs'

const execute = promisify(execFile)
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', windowsHide: true }).trim()

export async function checkRelease({ project, env, template, compose, base, login, visit }) {
  const cwd = mkdtempSync(join(tmpdir(), 'personal-blog-release-'))
  process.on('exit', () => rmSync(cwd, { recursive: true, force: true }))
  // 只改临时副本中的迁移和页面入口，原站及工作区源码保持不动。
  for (const path of [
    template, 'compose.docker.yaml', 'compose.production.yaml', 'scripts/compose.mjs', 'scripts/release.mjs',
    'Dockerfile', '.dockerignore', 'app', 'public', 'shared', 'server', 'package.json', 'package-lock.json',
    'nuxt.config.ts', 'tsconfig.json', 'backend/Dockerfile', 'backend/.dockerignore', 'backend/pom.xml',
    'backend/src/main', 'nginx',
  ]) cpSync(path, join(cwd, path), { recursive: true })

  async function run(action, version, expectedFailure, overrides) {
    const args = ['scripts/release.mjs', action, template.includes('production') ? 'prod' : 'docker',
      '--env-file', template]
    if (version) args.push(version)
    try {
      const { stdout } = await execute(process.execPath, args, {
        cwd, env: { ...env, ...overrides, COMPOSE_PROJECT_NAME: project }, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
      })
      assert.ok(!expectedFailure, '本应拒绝本次操作')
      return stdout
    } catch (error) {
      const message = error.stderr?.slice(-2400) || error.message
      if (!expectedFailure) throw Error(message)
      assert.match(message, expectedFailure)
    }
  }

  const containers = (...names) => compose('ps', '-q', ...names).split(/\r?\n/).sort()
  const images = () => docker('inspect', '--format', '{{.Image}}', ...containers('backend', 'frontend', 'nginx'))
    .split(/\r?\n/).sort()
  const original = images()
  const storage = containers('mysql', 'redis')
  const initial = containers()
  const lock = join(cwd, '.local', project + '.lock')
  mkdirSync(lock, { recursive: true })
  await run('release', 'busy', /已有站点操作/)
  assert.match(await run('status'), /可回滚版本 无/)
  rmdirSync(lock)
  await run('rollback', null, /没有与当前镜像对应的上一版/)
  await run('release', 'config', /运行配置与当前 Compose 不一致/, { BLOG_STATS_ENABLED: 'true' })
  const migration = join(cwd, 'backend/src/main/resources/db/migration/V999__release_test.sql')
  writeFileSync(migration, 'CREATE TABLE release_test (id INT PRIMARY KEY);')
  await run('release', 'future', /数据库兼容性检查未通过/)
  unlinkSync(migration)
  assert.deepEqual(containers(), initial)
  console.log('操作冲突、无历史回滚、配置不一致和待执行迁移均在切换前拦截')

  const proxy = join(cwd, 'nginx/proxy.inc')
  const content = readFileSync(proxy, 'utf8')
  writeFileSync(proxy, content + '\nlocation = /release-marker { return 200 "second"; }\n')
  const writer = await author(base, login)
  const headers = { Cookie: writer.cookie }
  const image = testGif()
  let url
  try {
    await run('release', 'second')
    assert.match(await run('status'), /当前版本 second/)
    assert.equal(await (await visit(base, '/release-marker')).text(), 'second')
    await visit(base, '/api/admin/portfolio', 200, headers)
    const upload = await writer.upload({ name: 'second.gif', mimeType: 'image/gif', buffer: image })
    assert.equal(upload.status(), 200)
    url = (await upload.json()).url
    const article = { id: 'new-after-release', title: '升级后发布', body: '![原图](' + url + ')' }
    assert.equal((await writer.put('admin/articles', { article, publish: true })).status(), 200)
  } finally {
    await writer.close()
  }
  const second = images()
  assert.equal(second.filter(id => original.includes(id)).length, 0)
  assert.deepEqual(containers('mysql', 'redis'), storage)
  console.log('三份应用镜像已更新，原会话可继续写作，数据库与 Redis 容器未更换')

  // 故意只破坏首页，容器就绪探针仍会返回成功。
  writeFileSync(proxy, content + '\nlocation = / { return 503; }\n')
  const file = join(cwd, '.local', 'releases', project + '.json')
  let interrupted
  watchFile(file, { interval: 250 }, () => {
    const data = readFileSync(file, 'utf8')
    if (JSON.parse(data).recovery) interrupted = data
  })
  try {
    await run('release', 'broken', /已自动恢复 second/)
  } finally {
    unwatchFile(file)
  }
  assert.deepEqual(images(), second)
  await visit(base, '/')
  assert.equal(await (await visit(base, '/release-marker')).text(), 'second')
  console.log('首页故障触发自动恢复，上一版仍可用')

  // 复现写完切换记录后进程中断，入口容器还未重建的情况。
  assert.ok(interrupted, '未找到切换期间的恢复记录')
  writeFileSync(file, interrupted)
  compose('rm', '--stop', '--force', 'nginx')
  await run('release', 'again', /上次切换未完成/)
  await run('rollback', null, /先恢复切换前的 Compose 配置/, { BLOG_STATS_ENABLED: 'true' })
  assert.match(await run('rollback'), /已恢复中断前的版本 second/)
  assert.equal(await (await visit(base, '/release-marker')).text(), 'second')
  console.log('切换中断后可以找回入口，并保留原有的回滚记录')

  await run('rollback')
  assert.deepEqual(images(), original)
  assert.deepEqual(containers('mysql', 'redis'), storage)
  await visit(base, '/release-marker', 404)
  await visit(base, '/api/admin/portfolio', 200, headers)
  const post = await visit(base, '/api/articles/new-after-release')
  assert.equal((await post.json()).title, '升级后发布')
  assert.deepEqual(Buffer.from(await (await visit(base, url)).arrayBuffer()), image)
  assert.match(await run('status'), /可回滚版本 无/)
  console.log('主动回滚复用了原始镜像，保留新文章、配图与登录会话')
}

export function cleanReleaseImages(project) {
  assert.match(project, /^personal-blog-check-[0-9a-f-]{36}$/)
  const names = docker('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}').split(/\r?\n/)
  const own = names.filter(name => name.startsWith(project + '-') && /:(candidate|rollback-[ab])$/.test(name))
  if (own.length) docker('image', 'rm', ...own)
}
