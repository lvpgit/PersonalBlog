import { existsSync } from 'node:fs'

if (!process.env.BLOG_MANAGEMENT_PORT && existsSync('.env')) process.loadEnvFile('.env')
const port = Number(process.env.BLOG_MANAGEMENT_PORT || 18088)
const base = `http://127.0.0.1:${port}/actuator`
const route = process.argv[2]

async function read(path) {
  const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(40_000) })
  // 尚未出现的状态分类没有计数器，健康检查在依赖不可用时仍返回状态。
  if (response.status === 404 && path.startsWith('/metrics/http.server.requests')) return {}
  if (!response.ok && !(path === '/health' && response.status === 503)) {
    throw new Error(`${path} 返回 HTTP ${response.status}`)
  }
  return response.json()
}

async function metric(name, ...tags) {
  const query = new URLSearchParams()
  for (const tag of tags) query.append('tag', tag)
  const { measurements = [] } = await read('/metrics/' + name + '?' + query)
  return Object.fromEntries(measurements.map(item => [item.statistic, item.value]))
}

async function monitor() {
  const tags = route ? ['uri:' + route] : []
  const http = (...extra) => metric('http.server.requests', ...tags, ...extra)
  const [health, active, idle, max, pending, all, client, server] = await Promise.all([
    read('/health'), metric('jdbc.connections.active'), metric('jdbc.connections.idle'),
    metric('jdbc.connections.max'), metric('hikaricp.connections.pending'),
    http(), http('outcome:CLIENT_ERROR'), http('outcome:SERVER_ERROR'),
  ])
  const { db, redis } = health.components
  console.log(`后端 ${health.status}  MySQL ${db.status}  Redis ${redis.status}`)
  console.log(`连接池  使用 ${active.VALUE}  空闲 ${idle.VALUE}  上限 ${max.VALUE}  等待 ${pending.VALUE}`)
  if (health.status !== 'UP') process.exitCode = 1
  const requests = all.COUNT
  if (!requests) {
    console.log('尚无匹配的请求。请使用接口模板，例如 /api/feed。')
    return
  }
  const errors = server.COUNT ?? 0
  const avg = (all.TOTAL_TIME * 1000 / requests).toFixed(1)
  console.log(`${route || '全部接口'}  请求 ${requests}  平均 ${avg} ms  近期最大 ${(all.MAX * 1000).toFixed(1)} ms`)
  console.log(`4xx ${client.COUNT ?? 0}  5xx ${errors}  服务端错误率 ${(errors / requests * 100).toFixed(2)}%`)
}

monitor().catch(error => {
  console.error(`无法读取 ${base}，请确认后端和管理端口。${error.message}`)
  process.exitCode = 1
})
