import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

if (existsSync('.env')) {
  console.log('已保留现有 .env。')
} else {
  const settings = readFileSync('.env.example', 'utf8')
    .replace(/^(\w+_PASSWORD)=$/gm, (_, key) => key + '=' + randomBytes(18).toString('hex'))
  writeFileSync('.env', settings, { flag: 'wx', mode: 0o600 })
  console.log('本机配置已生成。首次创建写作台账号时使用 .env 中的 BLOG_ADMIN_USERNAME 和 BLOG_ADMIN_PASSWORD。')
}
