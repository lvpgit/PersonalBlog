import assert from 'node:assert/strict'
import { test } from 'node:test'
import { archiveImages } from '../app/utils/markdown.ts'

const origin = 'http://127.0.0.1:3000'
const site = 'https://blog.example'
const name = 'b8a80a8a-6edf-4757-893b-7ca013dcb7eb.png'
const path = '/api/media/' + name
const local = 'images/' + name
const pack = (text, images) => archiveImages(text, origin, site, name => images.add(name))

test('offline images keep original Markdown, including titles, wrapped URLs, tables and shared references', () => {
  const gif = name.replace('png', 'gif')
  const md = (image, motion) => [
    '[图]: <' + image + '> "原始标题"', '',
    '> [![架构 *图*][图]](/articles/project)', '',
    '![图][] 和 ![图]', '',
    '![第二张](\n  ' + motion + '\n  "两行标题")', '',
    '| 示例 | 说明 |\n| --- | --- |\n| ![演示](' + motion + ') | 配置 |',
    '', '![同一张](' + image + ' "保留标题")', '',
  ].join('\r\n')
  const images = new Set()
  assert.equal(pack(md(site + path + '?w=960#原图', '../api/media/' + gif), images), md(local, 'images/' + gif))
  assert.deepEqual([...images].sort(), [name, gif].sort())
  assert.equal(pack('![重用](' + origin + path + ')', images), '![重用](' + local + ')')
  assert.equal(images.size, 2)
})

test('original offsets survive normalized domain names and reference labels containing a media path', () => {
  const domain = 'https://测试.中国'
  const md = '![中文域名](<' + domain + path + '>)\n\n![' + path + '][]\n\n[' + path + ']: ' + path
  const lines = []
  const result = archiveImages(md, origin, new URL(domain).origin, (_, line) => lines.push(line))
  assert.equal(result, '![中文域名](<' + local + '>)\n\n![' + path + '][]\n\n[' + path + ']: ' + local)
  assert.deepEqual(lines, [1, 3])
})

test('only rendered image destinations change, even if a link or example contains the exact same path', () => {
  const image = '![示例](' + path + ')'
  const unchanged = [
    '~~~md\n' + image + '\n~~~', '    ' + image, '`' + image + '`', '\\' + image,
    '[普通链接](' + path + ')', '[未用]: ' + path, '$' + image + '$', '直接展示 ' + path,
  ].join('\n\n')
  const files = new Set()
  assert.equal(pack(unchanged, files), unchanged)
  assert.equal(files.size, 0)
  const sample = '`' + image + '` ' + image + ' [下载](' + path + ')'
  assert.equal(pack(unchanged + '\n\n' + sample, files),
    unchanged + '\n\n`' + image + '` ![示例](' + local + ') [下载](' + path + ')')
  assert.deepEqual([...files], [name])
})

test('external images, local paths and non-image endpoints are never downloaded', () => {
  const skipped = ['https://outside.example' + path, '//other.example' + path,
    'https://blog.example@outside.example' + path, 'https://blog.example.evil' + path,
    '/api/admin/images', '/api/media/not-an-upload.png', '/unrelated' + path, path + '.txt',
    path.replace('.png', '.pdf'), './example.png', 'file:///local' + path, 'data:image/gif;base64,QQ==',
  ].map(src => '![原样](' + src + ')').join('\n')
  const files = new Set()
  assert.equal(pack(skipped, files), skipped)
  assert.equal(files.size, 0)
})
