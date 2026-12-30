import { readFileSync } from 'node:fs'
import { docker } from './compose.mjs'

export const apps = ['backend', 'frontend', 'nginx']
export const isCommit = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value)

// 仓库由部署端指定。清单只能选择这个仓库中三个生产镜像的内容摘要。
export function checkManifest(manifest, repository) {
  if (manifest?.repository !== repository) throw Error('镜像仓库与部署配置不一致。')
  if (!isCommit(manifest.revision)) {
    throw Error('镜像清单缺少完整 Git 提交号。')
  }
  for (const app of apps) {
    const digest = manifest.images?.[app]
    if (typeof digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(digest)) {
      throw Error(app + ' 镜像摘要无效。')
    }
  }
  return manifest
}

export function readManifest(path) {
  if (!path) throw Error('请指定 CI 生成的 blog-images.json。')
  const repository = process.env.BLOG_IMAGE_REPOSITORY || 'ghcr.io/lvpgit/personalblog'
  const content = readFileSync(path, 'utf8')
  let manifest
  try {
    manifest = JSON.parse(content)
  } catch {
    throw Error('镜像清单格式错误，请使用 CI 生成的 blog-images.json。')
  }
  return checkManifest(manifest, repository)
}

export function pullImages({ repository, revision, images }) {
  const read = (...args) => docker(args, { stdout: 'pipe' })
  if (read('version', '--format', '{{.Server.Os}}/{{.Server.Arch}}') !== 'linux/amd64') {
    throw Error('预构建镜像仅支持 Linux x86-64，请改用源码构建。')
  }
  const ids = {}
  for (const app of apps) {
    const ref = `${repository}-${app}@${images[app]}`
    docker(['pull', ref])
    const format = '{{.Id}} {{index .Config.Labels "org.opencontainers.image.revision"}} {{index .Config.Labels "org.opencontainers.image.title"}}'
    const [id, commit, service] = read('image', 'inspect', '--format', format, ref).split(' ')
    if (commit !== revision || service !== app) throw Error(app + ' 的提交号或服务名与清单不一致。')
    ids[app] = id
  }
  return ids
}

export function tagImages(name, ids, tag) {
  for (const app of apps) docker(['image', 'tag', ids[app], `${name}-${app}:${tag}`])
}
