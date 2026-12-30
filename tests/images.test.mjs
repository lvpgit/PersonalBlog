import assert from 'node:assert/strict'
import test from 'node:test'
import { checkManifest } from '../scripts/images.mjs'

const repository = 'ghcr.io/example/blog'
const revision = 'a'.repeat(40)
const digest = n => 'sha256:' + n.repeat(64)
const images = { backend: digest('1'), frontend: digest('2'), nginx: digest('3') }
const manifest = { repository, revision, images }

test('部署只接受指定仓库，清单不能自行切换镜像来源', () => {
  assert.deepEqual(checkManifest(manifest, repository), manifest)
  assert.throws(() => checkManifest(manifest, 'ghcr.io/other/blog'), /仓库/)
})

test('以完整 Git 提交号标识版本，拒绝分支、短提交号和空版本', () => {
  for (const value of ['main', 'abcdef0', '', null]) {
    assert.throws(() => checkManifest({ ...manifest, revision: value }, repository), /提交号/)
  }
})

test('逐项检查三份镜像摘要，不允许缺项、浮动标签或截断摘要', () => {
  for (const [app, value] of [['backend', undefined], ['frontend', 'latest'], ['nginx', 'sha256:0123']]) {
    const invalid = { ...manifest, images: { ...images, [app]: value } }
    assert.throws(() => checkManifest(invalid, repository), new RegExp(app + ' 镜像摘要无效'))
  }
})
