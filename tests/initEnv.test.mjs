import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

test('开发、容器预览和生产环境独立生成密码，重复初始化保留原配置', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'personal-blog-env-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  for (const file of ['.env.example', '.env.production.example']) {
    copyFileSync(new URL('../' + file, import.meta.url), join(cwd, file))
  }
  const script = fileURLToPath(new URL('../scripts/init-env.mjs', import.meta.url))
  const init = (...args) => execFileSync(process.execPath, [script, ...args], { cwd })
  const read = file => readFileSync(join(cwd, file), 'utf8')

  init()
  const local = read('.env')
  init('--docker')
  const stack = read('.env.docker')
  init('--production')
  const production = read('.env.production')
  const settings = [local, stack, production].map(text => parseEnv(text))
  assert.equal(settings[2].BLOG_BIND_ADDRESS, '127.0.0.1')
  assert.equal(settings[2].NUXT_PUBLIC_INDEXABLE, 'false')
  assert.equal(settings[2].BLOG_STATS_ENABLED, 'false')
  for (const key of ['MYSQL_PASSWORD', 'MYSQL_ROOT_PASSWORD', 'REDIS_PASSWORD', 'BLOG_ADMIN_PASSWORD']) {
    const passwords = settings.map(env => env[key])
    assert.ok(passwords.every(Boolean), key)
    assert.equal(new Set(passwords).size, 3, key)
  }
  init('--production')
  init('--docker')
  assert.ok(read('.env.production') === production)
  assert.ok(read('.env.docker') === stack)
  assert.ok(read('.env') === local)
})
