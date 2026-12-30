import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

// 每半秒在容器内读一次 cgroup v2。/proc/uptime 让五个服务与两个构建步骤共用时钟。
function sampler(name) {
  return `cd /sys/fs/cgroup
while true; do
  read t rest < /proc/uptime
  read key cpu < cpu.stat
  read mem < memory.current
  read peak < memory.peak
  awk -v row="BLOG_STAT ${name} $t $cpu $mem $peak" '
    $1 == "inactive_file" { cache = $2 }
    $1 == "oom_kill" { kills = $2 }
    END { print row, cache, kills }
  ' memory.stat memory.events
  sleep 0.5
done`
}

// 只改测试副本。依赖层可以复用，每轮强制重跑源码编译并与运行站共享同一对 CPU。
export function measureBuild(cwd, cpus, runId) {
  for (const [file, name, command] of [
    ['Dockerfile', 'nuxtBuild', 'npm run postinstall && npm run build'],
    ['backend/Dockerfile', 'javaBuild', 'mvn -B -ntp -DskipTests package'],
  ]) {
    const path = join(cwd, file)
    const source = readFileSync(path, 'utf8')
    assert.ok(source.includes(command), '编译命令已更改，请核对 ' + file)
    const step = `<<'CAPACITY'
set -e
echo ${runId}
taskset -pc ${cpus} $$
(
${sampler(name)}
) &
probe=$!
${command}
kill "$probe"
CAPACITY`
    writeFileSync(path, source.replace(command, () => step))
  }
}

export function monitor(project) {
  const samples = []
  function capture(line) {
    const row = line.match(/BLOG_STAT (\w+) ([\d.]+) (\d+) (\d+) (\d+) (\d+) (\d+)$/)
    if (!row) return
    const [time, cpu, bytes, high, cache, kills] = row.slice(2).map(Number)
    samples.push({ service: row[1], time, cpu, bytes, high, cache, kills })
  }

  // 以临时项目标签过滤启动事件，发布期间也能跟踪新容器与一次性数据库校验进程。
  const listen = (args, handler) => {
    const child = spawn('docker', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] })
    createInterface({ input: child.stdout }).on('line', handler)
    return child
  }
  const events = listen(['events', '--filter', 'event=start', '--filter', 'type=container',
    '--filter', 'label=com.docker.compose.project=' + project,
    '--format', '{{.Actor.ID}} {{index .Actor.Attributes "com.docker.compose.service"}} {{index .Actor.Attributes "com.docker.compose.oneoff"}}',
  ], line => {
    const [id, service, oneOff] = line.split(' ')
    const name = oneOff.toLowerCase() === 'true' ? 'schemaCheck' : service
    listen(['exec', id, 'sh', '-c', sampler(name)], capture)
  })
  return { samples, capture, stop: () => events.kill() }
}

const mib = value => Math.round(value / 1024 / 1024)
export const round = n => Math.round(n * 10) / 10

export function resources(samples) {
  const rows = samples.toSorted((a, b) => a.time - b.time)
  const services = {}
  for (const [name, list] of Object.entries(Object.groupBy(rows, s => s.service))) {
    let cpu = 0
    let elapsed = 0
    let maxCpu = 0
    for (let i = 1; i < list.length; i++) {
      const delta = (list[i].cpu - list[i - 1].cpu) / 1e6
      const seconds = list[i].time - list[i - 1].time
      if (delta < 0 || seconds <= 0 || seconds > 1.5) continue
      cpu += delta
      elapsed += seconds
      maxCpu = Math.max(maxCpu, delta / seconds)
    }
    services[name] = {
      cpuPct: elapsed ? round(100 * cpu / elapsed) : null, peakCpuPct: round(100 * maxCpu),
      peakMiB: mib(Math.max(...list.map(s => s.bytes - s.cache))),
      chargedMiB: mib(Math.max(...list.map(s => s.bytes))),
      lifetimePeakMiB: mib(Math.max(...list.map(s => s.high))),
      oomKills: Math.max(...list.map(s => s.kills)),
    }
  }

  const builds = rows.filter(s => s.service === 'javaBuild' || s.service === 'nuxtBuild')
  const stats = { ...peaks(rows), services }
  if (builds.length) {
    const end = builds.at(-1).time
    stats.compile = peaks(rows.filter(s => s.time >= builds[0].time && s.time <= end))
    stats.afterCompile = peaks(rows.filter(s => s.time > end))
  }
  return stats
}

function peaks(rows) {
  // 发布期间各服务的峰值不同时出现，只合计同一采样窗口内各进程最近的读数。
  const live = new Map()
  let peak = 0
  let charged = 0
  for (const s of rows) {
    live.set(s.service, s)
    let memory = 0
    let total = 0
    for (const r of live.values()) {
      if (s.time - r.time > 0.8) continue
      memory += r.bytes - r.cache
      total += r.bytes
    }
    peak = Math.max(peak, memory)
    charged = Math.max(charged, total)
  }
  return { peakMiB: mib(peak), chargedMiB: mib(charged) }
}
