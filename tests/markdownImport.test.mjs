import assert from 'node:assert/strict'
import { test } from 'node:test'
import { strToU8, zipSync } from 'fflate'
import { imageDestinations, replaceImageDestinations } from '../app/utils/markdown.ts'
import { matchImages, readMarkdownArchive } from '../app/utils/markdownArchive.ts'
import { readMarkdownFile } from '../app/utils/markdownFile.ts'

const archive = entries => new File([zipSync(entries)], '笔记.zip')
const image = strToU8('相同内容')

test('a nested archive resolves relative paths, escaped names and shared images without touching examples or remote URLs', async () => {
  const md = (a, b) => [
    '![正文](<' + a + '> "图片标题")', '', '![示例][图]', '', '[图]: ' + b + ' "引用标题"', '',
    '![外站](https://other.example/a.png)', '![站内](/api/media/a.png)', '![外链](//example.com/b.jpg)',
    '`![代码](示例.png)` [下载](../images/图%20一.png)', '~~~md\n![围栏](missing.png)\n~~~',
  ].join('\n')
  const bundle = await readMarkdownArchive(archive({
    '专题/笔记/正文.MARKDOWN': strToU8(md('../images/图 一.png', './图%20二.jpg?width=900#fragment')),
    '专题/images/图 一.png': image, '专题/笔记/图 二.jpg': image, '未使用.gif': strToU8('另一张图'),
    '专题/readme.MD': strToU8('# 导言'), '__MACOSX/._正文.md': image, '目录/无关.txt': image,
  }))
  assert.equal(bundle.notes.length, 2)
  const { path, file } = bundle.notes[0]
  const note = await readMarkdownFile(file)
  assert.equal(note.title, '正文')
  const { images, missing } = matchImages(path, imageDestinations(note.body), bundle.images)
  assert.equal(images.length, 2)
  assert.deepEqual(missing, [])
  assert.equal(images[0].key, images[1].key)
  assert.equal(images[1].file.name, '图 二.jpg')
  assert.equal(images[0].file.name, '图 一.png')
  assert.equal(replaceImageDestinations(note.body, images.map(link => ({ ...link, src: '/api/media/x.png' }))),
    md('/api/media/x.png', '/api/media/x.png'))
})

test('missing files, unsupported formats and paths escaping the archive keep the correct body lines', () => {
  const paths = ['在此\\..\\..\\other\\图.png', '../other/图.png', '../../other/图.png', 'a%ZZ.jpg', 'x.svg', 'file:///local.png', './missing.png']
  const body = paths.map(p => '![](' + p + ')').join('\n')
  const files = new Map([['other/图.png', { key: 'demo', file: new File([image], '图.png') }]])
  const { images, missing } = matchImages('notes/a.md', imageDestinations(body), files)
  assert.equal(images.length, 2)
  assert.deepEqual(missing.map(x => x.src), paths.slice(2))
  assert.deepEqual(missing.map(x => x.line), [3, 4, 5, 6, 7])
})

test('bad archives, conflicting names and oversized entries are rejected before creating drafts', async () => {
  await assert.rejects(readMarkdownArchive(new File(['bad zip'], 'bad.zip')), /ZIP/)
  await assert.rejects(readMarkdownArchive(archive({ 'a.png': image })), /找不到/)
  for (const name of ['../x.md', 'a/../x.md', '/a.png', 'C:\\Users\\a.jpg']) {
    await assert.rejects(readMarkdownArchive(archive({ 'a.md': image, [name]: image })), /路径/)
  }
  await assert.rejects(readMarkdownArchive(archive({ 'a.md': image, './a.md': image })), /重名/)
  const mb = 1024 * 1024
  await assert.rejects(readMarkdownArchive(archive({ '超长.md': new Uint8Array(4 * mb + 1) })), /4 MB/)
  await assert.rejects(readMarkdownArchive(archive({ 'x.md': image, 'x.png': new Uint8Array(5 * mb + 1) })), /5 MB/)
})

test('a same-size change to a stored article or image fails the ZIP integrity check', async () => {
  for (const [name, text] of [['笔记.md', 'original-article'], ['img.png', 'original-image']]) {
    const data = zipSync({ '笔记.md': image, [name]: strToU8(text) }, { level: 0 })
    const start = Buffer.from(data).indexOf(text)
    assert.ok(start > 0)
    data[start] ^= 1
    await assert.rejects(readMarkdownArchive(new File([data], '笔记.zip')), /校验失败/)
  }
})
