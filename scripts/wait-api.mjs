import { existsSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

if (existsSync('.env')) process.loadEnvFile('.env')
const url = new URL('/api/ready', process.env.NUXT_API_BASE || 'http://127.0.0.1:18086')
const deadline = Date.now() + 120_000
while (true) {
  const response = await fetch(url, { signal: AbortSignal.timeout(2000) }).catch(() => null)
  if (response?.status === 204) break
  await response?.body?.cancel()
  if (Date.now() >= deadline) throw new Error('后端尚未就绪，请检查 npm run backend 的运行日志。')
  await delay(500)
}
