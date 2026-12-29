import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const envFile = process.argv.includes('--docker') ? '.env.docker' : '.env'
const template = readFileSync('.env.example', 'utf8')
const generate = text => text.replace(/^(\w+_PASSWORD)=$/gm, (_, key) => key + '=' + randomBytes(18).toString('hex'))

if (existsSync(envFile)) {
  const settings = parseEnv(readFileSync(envFile, 'utf8'))
  const missing = template.split(/\r?\n/).filter(line =>
    line.startsWith('REDIS_') && !Object.hasOwn(settings, line.split('=')[0]))
  if (missing.length) appendFileSync(envFile, '\n' + generate(missing.join('\n')) + '\n')
  console.log(missing.length ? '已补齐 Redis 配置，原有设置保持不变。' : `已保留现有 ${envFile}。`)
} else {
  writeFileSync(envFile, generate(template), { flag: 'wx', mode: 0o600 })
  console.log(`已生成 ${envFile}。首次登录写作台请查看其中的 BLOG_ADMIN_USERNAME 和 BLOG_ADMIN_PASSWORD。`)
}
