import { execFileSync } from 'node:child_process'
import { mkdirSync, rmdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'

export function docker(args, { stdin = 'ignore', stdout = 'inherit', input } = {}) {
  return execFileSync('docker', args, {
    encoding: 'utf8', windowsHide: true, input, stdio: [input ? 'pipe' : stdin, stdout, 'inherit'],
  })?.trim()
}

// 备份、发布和回滚必须使用与启动命令相同的环境和 Compose 项目。
export function siteCommand() {
  const { values, positionals: [action, target, argument] } = parseArgs({
    allowPositionals: true, options: { 'env-file': { type: 'string' }, images: { type: 'string' } },
  })
  if (!['docker', 'prod'].includes(target)) throw Error('请选择 docker 或 prod 环境。')
  if (values.images !== undefined && (action !== 'restore' || target !== 'prod')) {
    throw Error('--images 只适用于生产环境恢复。')
  }
  const envFile = values['env-file'] ?? (target === 'prod' ? '.env.production' : '.env.docker')
  const stack = ['compose', '--env-file', envFile, '-f', 'compose.docker.yaml']
  if (target === 'prod') stack.push('-f', 'compose.production.yaml')
  const compose = (...args) => docker([...stack, ...args])
  const inspect = (...args) => docker([...stack, ...args], { stdout: 'pipe' })
  let config
  try {
    config = JSON.parse(inspect('config', '--format', 'json'))
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }

  // compose down 后即使没有容器，命名卷里也可能已有文章和上传文件。
  function empty() {
    if (inspect('ps', '--all', '--quiet')) return false
    const existing = docker(['volume', 'ls', '-q'], { stdout: 'pipe' }).split(/\r?\n/)
    return !Object.values(config.volumes).some(volume => existing.includes(volume.name))
  }

  // 备份会暂停后端，不能与同一站点的版本切换同时进行。
  async function run(task) {
    const lock = resolve('.local', config.name + '.lock')
    try {
      if (action === 'status') return await task()
      mkdirSync('.local', { recursive: true })
      mkdirSync(lock)
      try {
        await task()
      } finally {
        rmdirSync(lock)
      }
    } catch (error) {
      console.error(error.code === 'EEXIST' && error.path === lock
        ? '已有站点操作在进行，请检查 ' + lock : error.message)
      process.exitCode = 1
    }
  }
  return { action, target, argument, imageFile: values.images, stack, compose, inspect, config, empty, run }
}
