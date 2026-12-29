import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  closeSync, createReadStream, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const { values, positionals: [action, target, directory] } = parseArgs({
  allowPositionals: true, options: { 'env-file': { type: 'string' } },
})
const production = target === 'prod'
const envFile = values['env-file'] ?? (production ? '.env.production' : '.env.docker')
const stack = ['compose', '--env-file', envFile, '-f', 'compose.docker.yaml']
if (production) stack.push('-f', 'compose.production.yaml')

function docker(args, input = 'ignore', output = 'inherit') {
  return execFileSync('docker', args, {
    encoding: 'utf8', windowsHide: true, stdio: [input, output, 'inherit'],
  })?.trim()
}

const compose = (...args) => docker([...stack, ...args])
const inspect = (...args) => docker([...stack, ...args], 'ignore', 'pipe')

// 通过容器内的管道传递应用库密码，命令行和导出文件均不包含连接凭据。
const mysqlOptions = String.raw`--defaults-extra-file=<(printf '[client]\npassword="%s"\n' "$(printf '%s' "$MYSQL_PASSWORD" | sed 's/["\\]/\\&/g')") -u "$MYSQL_USER" --default-character-set=utf8mb4`
const sql = command => ['exec', '-T', 'mysql', 'bash', '-eo', 'pipefail', '-c', command]
const tar = ['run', '--rm', '--no-deps', '-T', '--entrypoint', 'tar', 'backend', '-C', '/app/uploads']
const files = {
  'database.sql.gz': {
    backup: sql(`mysqldump ${mysqlOptions} --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table --hex-blob "$MYSQL_DATABASE" | gzip -1`),
    restore: sql(`gzip -dc | mysql ${mysqlOptions} --binary-mode --local-infile=0 "$MYSQL_DATABASE"`),
  },
  'uploads.tar.gz': {
    backup: [...tar, '--exclude=./.variants-v1', '--exclude=./upload-*.tmp', '-czf', '-', '.'],
    restore: [...tar, '--no-same-owner', '--no-same-permissions', '--keep-old-files', '-xzf', '-'],
  },
}

// 直接连接文件和容器标准流，避免将整个站点读入内存或经终端转换编码。
function transfer(folder, operation) {
  const saving = operation === 'backup'
  for (const [name, commands] of Object.entries(files)) {
    const fd = openSync(join(folder, name), saving ? 'wx' : 'r', 0o600)
    try {
      docker([...stack, ...commands[operation]], saving ? 'ignore' : fd, saving ? fd : 'inherit')
    } finally {
      closeSync(fd)
    }
  }
}

async function checksums(folder) {
  const sums = {}
  for (const name of Object.keys(files)) {
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(join(folder, name))) hash.update(chunk)
    sums[name] = hash.digest('hex')
  }
  return sums
}

async function backup(parent = '.local/backups') {
  const running = inspect('ps', '--status', 'running', '--services').split(/\r?\n/)
  if (!running.includes('mysql') || !running.includes('backend')) throw Error('请先启动要备份的站点。')
  mkdirSync(parent, { recursive: true, mode: 0o700 })
  const now = new Date().toISOString()
  const stamp = now.slice(0, 19).replaceAll(':', '-')
  const folder = mkdtempSync(join(realpathSync(parent), 'personal-blog-backup-' + stamp + '-'))
  // 停止应用写入，包括预约发布，避免数据库记录与原图来自不同时间。
  console.log('备份期间后端将短暂停止，导出结束后自动启动。')
  try {
    compose('stop', '--timeout', '40', 'backend')
    transfer(folder, 'backup')
    const manifest = { version: 1, createdAt: now, sha256: await checksums(folder) }
    writeFileSync(join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    console.log('备份完成，请妥善保存整个目录', folder)
  } catch (error) {
    if (realpathSync(folder) === folder) rmSync(folder, { recursive: true })
    throw error
  } finally {
    compose('up', '-d', '--no-build', '--no-recreate', '--no-deps', '--wait', '--wait-timeout', '120', 'backend')
  }
}

async function restore(folder) {
  if (!folder) throw Error('请指定备份目录。')
  const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'))
  if (manifest.version !== 1) throw Error('不支持该备份格式。')
  for (const [name, sum] of Object.entries(await checksums(folder))) {
    if (manifest.sha256?.[name] !== sum) throw Error(name + ' 校验失败，未开始恢复。')
  }

  // 即使之前执行过 compose down，命名卷也可能仍然保存着文章或文件。
  const { name, volumes } = JSON.parse(inspect('config', '--format', 'json'))
  const existing = docker(['volume', 'ls', '-q'], 'ignore', 'pipe').split(/\r?\n/)
  if (inspect('ps', '--all', '--quiet') || Object.values(volumes).some(volume => existing.includes(volume.name))) {
    throw Error('目标项目 ' + name + ' 已有容器或数据卷，请使用全新环境。')
  }

  console.log('校验通过，正在恢复到新项目', name)
  compose('build', 'backend')
  compose('up', '-d', '--wait', '--wait-timeout', '180', 'mysql')
  transfer(folder, 'restore')
  console.log('恢复完成，网站尚未启动。核对域名和公开范围后运行 npm run ' + target + ':up -- --build。')
}

try {
  if (!['docker', 'prod'].includes(target)) throw Error('请选择 docker 或 prod 环境。')
  if (action === 'backup') await backup(directory)
  else if (action === 'restore') await restore(directory)
  else throw Error('请选择 backup 或 restore。')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
