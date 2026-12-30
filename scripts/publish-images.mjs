import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { docker } from './compose.mjs'
import { apps, checkManifest, isCommit } from './images.mjs'

const { GITHUB_REPOSITORY: project, GITHUB_SHA: revision } = process.env
const output = process.argv[2]
if (!project || !isCommit(revision) || !output) throw Error('需要 GitHub 仓库、提交号和清单路径。')
const repository = process.env.BLOG_IMAGE_REPOSITORY || 'ghcr.io/' + project.toLowerCase()
const images = {}
const dir = mkdtempSync(join(tmpdir(), 'personal-blog-build-'))
try {
  for (const app of apps) {
    const meta = join(dir, app + '.json')
    docker(['buildx', 'build', '--platform', 'linux/amd64', '--push', '--metadata-file', meta,
      '--tag', `${repository}-${app}:sha-${revision}`,
      '--label', 'org.opencontainers.image.source=https://github.com/' + project,
      '--label', 'org.opencontainers.image.revision=' + revision,
      '--label', 'org.opencontainers.image.title=' + app,
      ...(app === 'nginx' ? ['--target', 'production'] : []),
      app === 'frontend' ? '.' : app])
    images[app] = JSON.parse(readFileSync(meta, 'utf8'))['containerimage.digest']
  }
  // 只在三次推送全部成功后交付同一份清单。
  const manifest = checkManifest({ repository, revision, images }, repository)
  writeFileSync(output, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
