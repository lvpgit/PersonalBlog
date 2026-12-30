import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import tls from 'node:tls'
import { freePort } from './bench-site.mjs'

// 临时站点只读配置模板，使用一次性账号和证书。
export async function testSite(production) {
  const template = production ? '.env.production.example' : '.env.example'
  const login = { username: 'test_author', password: randomUUID() }
  const env = {
    ...process.env, BLOG_WEB_PORT: '0', BLOG_SEED_SAMPLES: 'false', BLOG_STATS_ENABLED: 'false',
    MYSQL_DATABASE: 'blog_test', MYSQL_USER: 'blog', MYSQL_PASSWORD: randomUUID(),
    MYSQL_ROOT_PASSWORD: randomUUID(), REDIS_PASSWORD: randomUUID(),
    BLOG_ADMIN_USERNAME: login.username, BLOG_ADMIN_PASSWORD: login.password,
    NUXT_PUBLIC_SITE_URL: '', NUXT_PUBLIC_INDEXABLE: 'false',
  }

  const files = ['-f', 'compose.docker.yaml']
  if (production) {
    files.push('-f', 'compose.production.yaml')
    const dir = mkdtempSync(join(tmpdir(), 'personal-blog-https-'))
    process.on('exit', () => rmSync(dir, { recursive: true, force: true }))
    const certs = join(dir, 'tls')
    mkdirSync(certs)
    const key = join(certs, 'privkey.pem')
    const cert = join(certs, 'fullchain.pem')
    const config = join(dir, 'openssl.cnf')
    writeFileSync(config, '[req]\ndistinguished_name=dn\n[dn]\n')
    execFileSync('openssl', [
      'req', '-config', config, '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
      '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1', '-keyout', key, '-out', cert,
    ], { windowsHide: true, encoding: 'utf8', stdio: 'pipe' })
    // 父目录仅测试用户可进入。只挂载内层目录，让容器内非 root 的 Nginx 能读一次性密钥。
    chmodSync(key, 0o644)
    tls.setDefaultCACertificates([readFileSync(cert, 'utf8')])
    Object.assign(env, {
      BLOG_TLS_DIR: certs, BLOG_DOMAIN: 'localhost', BLOG_BIND_ADDRESS: '127.0.0.1',
      BLOG_HTTP_PORT: '0', BLOG_HTTPS_PORT: String(await freePort()),
      BLOG_SEED_SAMPLES: 'true', NUXT_PUBLIC_SITE_URL: 'http://dev.invalid',
    })
  }
  return { template, env, files, login }
}

// 所有迁移、入口与资源限制实验都只修改临时副本。
export function releaseCopy(template, serverOnly = false) {
  const cwd = mkdtempSync(join(tmpdir(), 'personal-blog-release-'))
  process.on('exit', () => rmSync(cwd, { recursive: true, force: true }))
  const runtime = [
    template, 'compose.docker.yaml', 'compose.production.yaml', 'package.json',
    'scripts/compose.mjs', 'scripts/release.mjs', 'scripts/images.mjs', 'scripts/backup.mjs',
  ]
  const source = [
    'scripts/publish-images.mjs', 'Dockerfile', '.dockerignore', 'app', 'public', 'shared', 'server',
    'package-lock.json', 'nuxt.config.ts', 'tsconfig.json', 'backend/Dockerfile', 'backend/.dockerignore',
    'backend/pom.xml', 'backend/src/main', 'nginx',
  ]
  for (const path of serverOnly ? runtime : [...runtime, ...source]) cpSync(path, join(cwd, path), { recursive: true })
  return cwd
}

export function cleanReleaseImages(project) {
  assert.match(project, /^personal-blog-check-[0-9a-f-]{36}$/)
  const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', windowsHide: true }).trim()
  const names = docker('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}').split(/\r?\n/)
  const own = names.filter(name => name.startsWith(project + '-') && /:(candidate|rollback-[ab])$/.test(name))
  if (own.length) docker('image', 'rm', ...own)
}
