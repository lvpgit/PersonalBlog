import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { appendFileSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { testGif } from '../tests/studio.ts'
import { author } from './bench-http.mjs'
import { freePort } from './bench-site.mjs'
import { cleanReleaseImages, releaseCopy, testSite } from './test-compose.mjs'

const { env, template, files, login } = await testSite(true)
const source = releaseCopy(template)
const server = releaseCopy(template, true)
const project = 'personal-blog-check-' + randomUUID()
const address = '127.0.0.1:' + await freePort()
const repository = address + '/' + project
const base = 'https://localhost:' + env.BLOG_HTTPS_PORT
Object.assign(env, { COMPOSE_PROJECT_NAME: project, BLOG_IMAGE_REPOSITORY: repository })

function exec(file, args, cwd = server, vars = env) {
  return execFileSync(file, args, {
    cwd, env: vars, encoding: 'utf8', windowsHide: true, stdio: 'pipe', maxBuffer: 8 * 1024 * 1024,
  }).trim()
}
const docker = (...args) => exec('docker', args)
const compose = (...args) => docker('compose', '--env-file', template, ...files, ...args)
const manage = (action, ...args) => exec(process.execPath, [
  ['backup', 'restore'].includes(action) ? 'scripts/backup.mjs' : 'scripts/release.mjs',
  action, 'prod', '--env-file', template, ...args,
])
const containers = (...services) => compose('ps', '-q', ...services).split(/\r?\n/).sort()
const images = () => docker('inspect', '--format', '{{.Image}}', ...containers('backend', 'frontend', 'nginx'))
  .split(/\r?\n/).sort()

function publish(name) {
  const revision = randomBytes(20).toString('hex')
  const file = join(server, name + '.json')
  exec(process.execPath, ['scripts/publish-images.mjs', file], source,
    { ...env, GITHUB_REPOSITORY: 'test/PersonalBlog', GITHUB_SHA: revision })
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(manifest.revision, revision)
  assert.equal(manifest.repository, repository)
  return { file, manifest }
}

function cleanup() {
  compose('down', '--volumes', '--rmi', 'local')
  cleanReleaseImages(env.COMPOSE_PROJECT_NAME)
}

// 使用 Docker 引擎的回环地址。测试数据只保存在仓库容器的内存卷中。
let registry = docker('run', '-d', '--rm', '--name', project + '-registry', '--network', 'host',
  '--tmpfs', '/var/lib/registry', '-e', 'REGISTRY_HTTP_ADDR=' + address, 'registry:3')
try {
  const first = publish('first')
  assert.match(manage('deploy', first.file), /首次部署成功/)
  assert.ok(manage('status').includes('当前版本 ' + first.manifest.revision))
  const original = images()
  const storage = containers('mysql', 'redis')
  const before = containers()
  assert.throws(() => manage('deploy', first.file), /该版本正在运行/)
  console.log('无应用源码、无 Dockerfile 的服务器已按清单首次启动 HTTPS 站点')

  appendFileSync(join(source, 'nginx/proxy.inc'), '\nlocation = /release-marker { return 200 "updated"; }\n')
  const next = publish('next')
  const mixed = join(server, 'mixed.json')
  writeFileSync(mixed, JSON.stringify({ ...next.manifest,
    images: { ...next.manifest.images, frontend: first.manifest.images.frontend } }))
  assert.throws(() => manage('deploy', mixed), /frontend 的提交号或服务名与清单不一致/)
  assert.deepEqual(containers(), before)
  console.log('拒绝不同提交的混合镜像，原有容器均未被替换')

  const migration = join(source, 'backend/src/main/resources/db/migration/V999__image_test.sql')
  writeFileSync(migration, 'CREATE TABLE image_test (id INT PRIMARY KEY);')
  const pending = publish('pending')
  unlinkSync(migration)
  assert.throws(() => manage('deploy', pending.file), /数据库兼容性检查未通过/)
  assert.deepEqual(containers(), before)
  console.log('含待执行迁移的镜像已在切换前拦截')

  // 将新版 Nginx 标签重新指向旧镜像。清单里的摘要应仍能取回新版入口。
  const tag = repository + '-nginx:sha-' + next.manifest.revision
  docker('image', 'tag', repository + '-nginx@' + first.manifest.images.nginx, tag)
  docker('push', tag)
  const writer = await author(base, login)
  const image = testGif()
  let url
  try {
    assert.match(manage('deploy', next.file), /发布成功/)
    assert.equal(await (await fetch(base + '/release-marker')).text(), 'updated')
    assert.ok(manage('status').includes('可回滚版本 ' + first.manifest.revision))
    console.log('标签变动后仍按清单摘要取得正确的 Nginx 镜像')
    assert.ok(images().every(id => !original.includes(id)))
    assert.deepEqual(containers('mysql', 'redis'), storage)
    const upload = await writer.upload({ name: 'upgrade.gif', mimeType: 'image/gif', buffer: image })
    assert.equal(upload.status(), 200)
    url = (await upload.json()).url
    const article = { id: 'after-upgrade', title: '镜像升级', body: '![图片](' + url + ')' }
    assert.equal((await writer.put('admin/articles', { article, publish: true })).status(), 200)
  } finally {
    await writer.close()
  }
  console.log('三份生产镜像已切换，原会话可发布文章及图片，MySQL 与 Redis 未更换')

  const backups = join(server, 'backups')
  manage('backup', backups)
  const folder = join(backups, readdirSync(backups)[0])
  const restored = 'personal-blog-check-' + randomUUID()
  env.COMPOSE_PROJECT_NAME = restored
  const port = await freePort()
  env.BLOG_HTTPS_PORT = String(port)
  try {
    manage('restore', folder, '--images', next.file)
    assert.equal(compose('ps', '--services', '--status', 'running'), 'mysql')
    compose('up', '-d', '--no-build', '--wait', '--wait-timeout', '180')
    assert.ok(manage('status').includes('当前版本 ' + next.manifest.revision))
    assert.throws(() => manage('deploy', next.file), /该版本正在运行/)
    const site = 'https://localhost:' + port
    assert.equal(await (await fetch(site + '/release-marker')).text(), 'updated')
    assert.ok(Buffer.from(await (await fetch(site + url)).arrayBuffer()).equals(image))
    console.log('新项目用镜像清单完成备份恢复并启动，无需源码构建')
  } finally {
    cleanup()
    env.COMPOSE_PROJECT_NAME = project
    env.BLOG_HTTPS_PORT = new URL(base).port
  }

  docker('stop', '-t', '5', registry)
  registry = null
  const running = containers()
  assert.throws(() => manage('deploy', first.file), /docker pull/)
  assert.deepEqual(containers(), running)
  assert.match(manage('rollback'), /回滚成功/)
  assert.deepEqual(images(), original)
  assert.ok(manage('status').includes('当前版本 ' + first.manifest.revision))
  assert.deepEqual(containers('mysql', 'redis'), storage)
  assert.equal((await fetch(base + '/release-marker')).status, 404)
  assert.equal((await (await fetch(base + '/api/articles/after-upgrade')).json()).title, '镜像升级')
  assert.ok(Buffer.from(await (await fetch(base + url)).arrayBuffer()).equals(image))
  console.log('仓库不可用时发布未切换，离线回滚成功，新增文章和原图保留')
} finally {
  if (registry) docker('stop', '-t', '5', registry)
  cleanup()
  const refs = docker('image', 'ls', '--digests', '--no-trunc', '--format', '{{.Repository}} {{.Tag}} {{.Digest}}')
    .split(/\r?\n/).filter(line => line.startsWith(repository + '-'))
    .map(line => {
      const [repo, tag, digest] = line.split(' ')
      return tag === '<none>' ? repo + '@' + digest : repo + ':' + tag
    })
  if (refs.length) docker('image', 'rm', ...refs)
}
