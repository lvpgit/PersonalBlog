import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { testGif } from '../tests/studio.ts'
import { author } from './bench-http.mjs'

// 独立项目隔离容器、镜像和卷。只读配置模板，端口由 Docker 绑定时分配。
const project = 'personal-blog-check-' + randomUUID()
const login = { username: 'test_author', password: randomUUID() }
const env = {
  ...process.env, BLOG_WEB_PORT: '0', BLOG_SEED_SAMPLES: 'false', BLOG_STATS_ENABLED: 'false',
  MYSQL_DATABASE: 'blog_test', MYSQL_USER: 'blog', MYSQL_PASSWORD: randomUUID(),
  MYSQL_ROOT_PASSWORD: randomUUID(), REDIS_PASSWORD: randomUUID(),
  BLOG_ADMIN_USERNAME: login.username, BLOG_ADMIN_PASSWORD: login.password,
  NUXT_PUBLIC_SITE_URL: '', NUXT_PUBLIC_INDEXABLE: 'false',
}

function compose(command, ...args) {
  const stdout = command === 'ps' || command === 'port' ? 'pipe' : 'inherit'
  return execFileSync('docker', ['compose', '-p', project, '--env-file', '.env.example',
    '-f', 'compose.docker.yaml', command, ...args], {
    env, windowsHide: true, encoding: 'utf8', stdio: ['ignore', stdout, 'inherit'],
  })?.trim()
}

function start(...options) {
  compose('up', '-d', '--wait', '--wait-timeout', '240', ...options)
  const services = compose('ps', '--format', '{{.Service}} {{.Health}}').split(/\r?\n/).sort()
  const expected = ['backend', 'frontend', 'mysql', 'nginx', 'redis']
  assert.deepEqual(services, expected.map(name => name + ' healthy'))
  const address = compose('port', 'nginx', '8080')
  assert.match(address, /^127\.0\.0\.1:\d+$/)
  const ports = compose('ps', '--format', '{{.Service}} {{.Ports}}')
  const published = ports.split(/\r?\n/).filter(line => line.includes('->'))
  assert.deepEqual(published, ['nginx ' + address + '->8080/tcp'])
  console.log('五个服务均已就绪，唯一入口', address)
  return 'http://' + address
}

async function visit(base, path, status = 200, headers) {
  const res = await fetch(base + path, { headers, redirect: 'manual', signal: AbortSignal.timeout(15_000) })
  assert.equal(res.status, status, path + ' 返回 ' + res.status)
  return res
}

async function checkEntry(base) {
  await visit(base, '/api/ready', 204)
  const home = await visit(base, '/')
  assert.match(home.headers.get('cache-control'), /no-store/)
  const html = await home.text()
  const asset = html.match(/href="(\/_nuxt\/[^/"?]+\.css)"/)?.[1]
  assert.ok(asset, '首页缺少构建后的样式表')
  for (const state of ['MISS', 'HIT']) {
    const css = await visit(base, asset)
    assert.equal(css.headers.get('x-asset-cache'), state)
    assert.match(css.headers.get('cache-control'), /immutable/)
    assert.ok((await css.text()).length > 0)
  }

  const manifest = await visit(base, '/_nuxt/builds/latest.json')
  assert.equal(manifest.headers.get('x-asset-cache'), null)
  await visit(base, '/actuator/health', 404)

  // 只信任入口的实际地址，避免外部传入的转发头改变公开链接。
  const rss = await visit(base, '/rss.xml', 200, {
    'X-Forwarded-Proto': 'https', 'X-Forwarded-Host': 'example.invalid',
  })
  assert.match(rss.headers.get('cache-control'), /no-store/)
  assert.ok((await rss.text()).includes('<link>' + base + '/</link>'))
  console.log('Nginx 入口、静态资源缓存和 RSS 原始地址检查通过')
}

// 只检查服务端渲染的页面，避免把 Nuxt 注入的 JSON 数据当成访客可见内容。
async function page(base, path) {
  const res = await visit(base, path)
  return (await res.text()).split('</main>', 1)[0]
}

const profile = { name: '容器测试作者', skills: ['Docker'] }
const image = testGif()

async function publish(base) {
  const [portfolio, feed] = await Promise.all([visit(base, '/api/portfolio'), visit(base, '/api/feed')])
  const site = await portfolio.json()
  assert.equal(site.profile, null)
  assert.equal(site.sampleProfile, undefined)
  assert.deepEqual(site.series, [])
  assert.equal((await feed.json()).total, 0)
  await visit(base, '/api/admin/portfolio', 401)

  const writer = await author(base, login)
  async function put(path, data) {
    const res = await writer.put('admin/' + path, data)
    assert.equal(res.status(), 200, path + ' 保存失败 ' + res.status())
    return res.json()
  }
  try {
    await put('profile', { revision: site.revision, profile })
    const series = await put('series', { name: '部署笔记', summary: '' })
    const upload = await writer.upload({ name: 'volume.gif', mimeType: 'image/gif', buffer: image })
    assert.equal(upload.status(), 200)
    const { url } = await upload.json()
    const article = {
      id: 'first-post', title: '第一次部署', seriesId: series.id,
      body: '重建后仍可阅读。\n\n![配图](' + url + ')',
    }
    const draft = await put('articles', { article, publish: false })
    await visit(base, '/api/articles/' + article.id, 404)
    await visit(base, url, 404)
    const html = await page(base, '/')
    assert.ok(!html.includes('href="/series"'), '仅含草稿的专栏出现在导航栏')
    console.log('空站登录、资料保存、专栏创建与草稿配图私有检查通过')

    await put('articles', { article, publish: true, version: draft.changedAt })
    // 图片巡检由 Nuxt 处理，不能把所有 /api 请求直接交给 Spring Boot。
    const report = await writer.read('admin/images/references')
    assert.equal(report.sources[0].images[0].path, url)
    return { article, url }
  } finally {
    await writer.close()
  }
}

async function checkPublic(base, { article, url }) {
  const about = await page(base, '/about')
  assert.ok(about.includes(profile.name) && about.includes(profile.skills[0]), '关于我未展示已保存的资料')
  assert.ok(about.includes('href="/series"'), '发布后导航栏缺少专栏')
  const seriesPath = '/series/' + article.seriesId
  const articlePath = '/articles/' + article.id
  const list = await page(base, '/series')
  assert.ok(list.includes('href="' + seriesPath + '"'), '专栏列表缺少已公开的专栏')
  const series = await page(base, seriesPath)
  assert.ok(series.includes('href="' + articlePath + '"'), '专栏目录缺少已发布文章')
  const content = await page(base, articlePath)
  assert.ok(content.includes(article.title) && content.includes('src="' + url + '"'), '文章标题或配图缺失')
  const detail = await visit(base, '/api' + articlePath)
  assert.equal((await detail.json()).body, article.body)
  const original = await visit(base, url)
  assert.match(original.headers.get('cache-control'), /no-store/)
  assert.deepEqual(Buffer.from(await original.arrayBuffer()), image)
}

try {
  const base = start('--build')
  await checkEntry(base)
  const post = await publish(base)
  await checkPublic(base, post)
  console.log('访客可查看个人资料、专栏、文章和原图')

  // 移除所有容器及匿名卷，保留 MySQL 和上传文件所在的命名卷。
  compose('rm', '--stop', '--force', '--volumes')
  assert.equal(compose('ps', '--all', '--quiet'), '')
  await checkPublic(start(), post)
  console.log('重建后资料、专栏、文章和配图完整，原图字节一致')
} catch (error) {
  compose('logs', '--tail=40', 'backend', 'frontend', 'nginx')
  throw error
} finally {
  compose('down', '--volumes', '--rmi', 'local')
}
