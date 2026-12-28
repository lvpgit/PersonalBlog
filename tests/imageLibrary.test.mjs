import test from 'node:test'
import assert from 'node:assert/strict'
import { imageScopeMatches, imageMatches, imageName, imageSize, imageStatus, usageCount, usageLabel, usagePath, storageSummary, reuseMessage } from '../app/utils/imageLibrary.ts'

test('a currently public reference takes precedence over draft and history uses', () => {
  const usages = []
  assert.equal(imageStatus({ usages }), '未引用')
  usages.push({ kind: 'history', visible: false }, { kind: 'draft', visible: false })
  assert.equal(imageStatus({ usages }), '仅私有引用')
  usages.push({ kind: 'avatar', visible: true })
  assert.equal(imageStatus({ usages }), '公开引用')
  assert.equal(usageCount({ usages }), '公开 1 处 · 共 3 处')
})

test('search finds an old upload by reference or storage id, and a new one by basename', () => {
  const key = '01a2b345-e448-40bd-985c-ad3ac46ebb17.jpg'
  const old = { name: key, url: '/api/media/' + key, usages: [{ title: 'Nuxt 构建' }] }
  assert.equal(imageName(old), '旧图片 · 01a2b345.jpg')
  assert.ok(imageMatches(old, '  NUXT '))
  assert.ok(imageMatches(old, 'ad3ac46'))
  assert.ok(!imageMatches(old, '头像'))
  assert.ok(imageMatches({ ...old, name: '封面.JPG' }, '封面.jpg'))
  assert.equal(imageSize(1024 * 1024), '1.0 MB')
})

test('historical draft images link to the selected private snapshot', () => {
  const use = { kind: 'draftHistory', target: 'a', revisionId: 31, version: 3 }
  assert.equal(usageLabel(use), '草稿 3')
  assert.equal(usagePath(use), '/admin/write/a?history=1&version=31')
  const trashed = { ...use, trashed: true }
  assert.equal(usageLabel(trashed), '回收站 · 草稿 3')
  assert.equal(usagePath(trashed), '/admin?trash=a')
})

test('image usages return to the correct editor or exact publication', () => {
  assert.equal(usagePath({ kind: 'history', target: 'a', revisionId: 24 }), '/admin/write/a?history=1&version=24')
  assert.equal(usagePath({ kind: 'article', target: 'b' }), '/admin/write/b?history=1')
  assert.equal(usagePath({ kind: 'cover', target: 'demo' }), '/admin/projects?edit=demo')
  assert.equal(usagePath({ kind: 'draft', target: 'b' }), '/admin/write/b')
  assert.equal(usagePath({ kind: 'logo' }), '/admin/settings')
  assert.equal(usagePath({ kind: 'avatar' }), '/admin/profile')
})

test('filtering by use preserves mixed references without counting a previous draft as a current article', () => {
  const image = { usages: [{ kind: 'draftHistory' }, { kind: 'cover' }, { kind: 'avatar' }] }
  assert.ok(imageScopeMatches(image, '项目图片'))
  assert.ok(imageScopeMatches(image, '头像与标志'))
  assert.ok(imageScopeMatches(image, '历史版本'))
  assert.ok(!imageScopeMatches(image, '文章配图'))
  image.usages.push({ kind: 'draft' })
  assert.ok(imageScopeMatches(image, '文章配图'))
  assert.ok(imageScopeMatches({ usages: [] }, '全部用途'))
  assert.ok(!imageScopeMatches({ usages: [] }, '历史版本'))
})

test('storage includes trash once and counts private history as referenced', () => {
  const history = { kind: 'history', visible: false }
  const images = [
    { bytes: 23, usages: [history, history] },
    { bytes: 11, usages: [] },
    { bytes: 17, usages: [], trashedAt: 123456789 },
  ]
  assert.deepEqual(storageSummary(images), {
    referenced: { count: 1, bytes: 23 }, unused: { count: 1, bytes: 11 }, trash: { count: 1, bytes: 17 }, originals: 51,
  })
  assert.equal(storageSummary([]).originals, 0)
  assert.equal(imageSize(1024 ** 3), '1.0 GB')
})

test('reuse notices reflect the existing visibility and distinguish mixed ZIP imports', () => {
  const visible = { reused: true, visible: true }
  const privateImage = { reused: true, visible: false }
  assert.equal(reuseMessage({ reused: false }), '')
  assert.match(reuseMessage(visible), /当前公开/)
  assert.match(reuseMessage(privateImage), /仅自己可见/)
  assert.match(reuseMessage(visible, privateImage, { reused: false }), /2 张图片，其中 1 张当前公开/)
})
