import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

test('容器版独立生成密码，重复启动保留两套配置', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'personal-blog-env-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  copyFileSync(new URL('../.env.example', import.meta.url), join(cwd, '.env.example'))
  const script = fileURLToPath(new URL('../scripts/init-env.mjs', import.meta.url))
  const init = (...args) => execFileSync(process.execPath, [script, ...args], { cwd })
  const read = file => readFileSync(join(cwd, file), 'utf8')

  init()
  const local = read('.env')
  init('--docker')
  const stack = read('.env.docker')
  const host = parseEnv(local)
  const docker = parseEnv(stack)
  for (const key of ['MYSQL_PASSWORD', 'MYSQL_ROOT_PASSWORD', 'REDIS_PASSWORD', 'BLOG_ADMIN_PASSWORD']) {
    assert.ok(host[key] && docker[key] && host[key] !== docker[key], key)
  }
  init('--docker')
  assert.ok(read('.env.docker') === stack)
  assert.ok(read('.env') === local)
})
