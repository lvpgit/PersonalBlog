import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { docker, siteCommand } from './compose.mjs'

const { action, argument: version, stack, compose, inspect, config, run } = siteCommand()
const { name, services } = config
const apps = ['backend', 'frontend', 'nginx']
const directory = join('.local', 'releases')
const file = join(directory, name + '.json')
const repo = (app, tag) => name + '-' + app + ':' + tag
const images = get => Object.fromEntries(apps.map(app => [app, get(app)]))
const read = (...args) => docker(args, { stdout: 'pipe' })
const state = () => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}

function record(data) {
  mkdirSync(directory, { recursive: true })
  writeFileSync(file + '.tmp', JSON.stringify(data, null, 2) + '\n')
  renameSync(file + '.tmp', file)
}

const hashes = inspect('config', '--hash', '*').split(/\r?\n/).sort()

function running(names = [...apps, 'mysql', 'redis']) {
  const ids = inspect('ps', '--all', '--quiet', ...names).split(/\r?\n/)
  if (ids.length !== names.length) throw Error('请先启动 ' + names.join('、') + '。')
  const format = '{{index .Config.Labels "com.docker.compose.service"}} {{.Image}} {{.State.Health.Status}} {{index .Config.Labels "com.docker.compose.config-hash"}}'
  const rows = read('inspect', '--format', format, ...ids).split(/\r?\n/)
  const current = {}
  for (const row of rows) {
    const [service, image, health, hash] = row.split(' ')
    if (!hashes.includes(service + ' ' + hash)) throw Error(service + ' 运行配置与当前 Compose 不一致，请先核对配置。')
    if (health !== 'healthy') {
      if (action === 'status') console.log(service + ' 未就绪')
      else if (action === 'release' || !apps.includes(service)) throw Error(service + ' 未就绪，无法切换版本。')
    }
    current[service] = image
  }
  return images(app => current[app])
}

function tag(ids, target) {
  for (const app of apps) docker(['image', 'tag', ids[app], repo(app, target)])
}

function same(a, b) {
  return apps.every(app => a?.[app] === b[app])
}

// 用独立标签构建，任何一个服务构建失败都不改动线上镜像。
function build() {
  const overlay = images(app => ({
    image: repo(app, 'candidate'),
    build: { labels: { 'org.opencontainers.image.version': version } },
  }))
  docker([...stack, '-f', '-', 'build', ...apps], { input: JSON.stringify({ services: overlay }) })
  return images(app => read('image', 'inspect', '--format', '{{.Id}}', repo(app, 'candidate')))
}

// 通过已发布或待发布的新版镜像检查实际数据库。旧版不一定带有校验入口。
function validateSchema(tag) {
  const input = JSON.stringify({ services: { backend: { image: repo('backend', tag) } } })
  try {
    docker([...stack, '-f', '-', 'run', '--rm', '-T', '--no-deps', '--pull', 'never',
      '--entrypoint', 'java', 'backend', '-Dloader.main=io.github.lvpgit.blog.bootstrap.SchemaCheck',
      '-cp', 'blog.jar', 'org.springframework.boot.loader.launch.PropertiesLauncher'], { input })
  } catch {
    throw Error('数据库兼容性检查未通过，未切换版本。涉及迁移时请单独备份并验证升级。')
  }
}

function activate(release) {
  tag(release.images, 'latest')
  compose('up', '-d', '--no-build', '--pull', 'never', '--no-deps', '--wait', '--wait-timeout', '120', ...apps)
  if (!same(release.images, running())) throw Error('运行镜像与目标版本不一致。')

  // 从 Nginx 内部验证真实入口，保留 HTTPS 证书和域名校验，不依赖公网 DNS。
  const [, ...curl] = services.nginx.healthcheck.test
  const origin = new URL(curl.pop()).origin
  for (const [path, code] of [['/api/ready', '204'], ['/', '200'], ['/api/feed', '200']]) {
    const status = inspect('exec', '-T', 'nginx', ...curl, '--max-time', '15',
      '--output', '/dev/null', '--write-out', '%{http_code}', origin + path)
    if (status !== code) throw Error(path + ' 返回 ' + status)
  }
}

function change() {
  const saved = state()
  if (saved.recovery) {
    const { release, validator, configHashes } = saved.recovery
    if (action !== 'rollback') throw Error('上次切换未完成，请先执行回滚以恢复 ' + release.version + '。')
    if (configHashes.join() !== hashes.join()) throw Error('请先恢复切换前的 Compose 配置。')
    running(['mysql', 'redis'])
    validateSchema(validator)
    activate(release)
    delete saved.recovery
    record(saved)
    return console.log('已恢复中断前的版本', release.version)
  }

  const ids = running()
  const managed = same(saved.current?.images, ids)
  const current = managed ? saved.current : { version: '原始镜像-' + ids.frontend.slice(7, 19), images: ids }
  const previous = managed && saved.previous
  if (action === 'status') {
    console.log('当前版本', current.version)
    console.log('可回滚版本', previous?.version ?? '无')
    return
  }

  let next
  if (action === 'release') {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(version ?? '')) throw Error('请指定版本号，例如 v0.54.0。')
    if (version === current.version) throw Error('该版本正在运行，请使用新的版本号。')
    next = { version, images: build() }
  } else {
    if (!previous) throw Error('没有与当前镜像对应的上一版。')
    for (const id of Object.values(previous.images)) read('image', 'inspect', '--format', '{{.Id}}', id)
    next = previous
  }

  // 交替保留两组标签。新版本验证通过前，上一版的镜像仍然可用。
  const slot = saved.slot === 'a' ? 'b' : 'a'
  tag(ids, 'rollback-' + slot)
  const validator = action === 'release' ? 'candidate' : 'rollback-' + slot
  validateSchema(validator)
  record({ ...saved, recovery: { release: current, validator, configHashes: hashes } })
  try {
    activate(next)
    record({ current: next, previous: action === 'release' ? current : null, slot })
  } catch (error) {
    console.error('版本切换失败，正在恢复', current.version, error.message)
    activate(current)
    record(saved)
    throw Error('已自动恢复 ' + current.version + '，本次切换未生效。')
  }
  console.log(action === 'release' ? '发布成功' : '回滚成功', next.version)
}

await run(() => {
  if (!['release', 'rollback', 'status'].includes(action)) throw Error('请选择 release、rollback 或 status。')
  change()
})
