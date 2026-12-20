import { test } from 'node:test'
import assert from 'node:assert/strict'
import { markdownFilename, markdownSource, readMarkdownFile } from '../app/utils/markdownFile.ts'
import { articleImages, hasLocalImages } from '../app/utils/markdown.ts'

const read = (source, name = '本机笔记.md') => readMarkdownFile(new File([source], name))

test('an opening H1 becomes the title and UTF-8 BOM and line endings are normalized', async () => {
  const body = '## 第一节\n\n    代码  \n\t缩进\n\n'
  const note = await read('\uFEFF\r\n# 开发手记 ###\r\n\r\n' + body.replaceAll('\n', '\r\n'), 'other.MarkDown')
  assert.deepEqual(note, { title: '开发手记', summary: '', tags: [], body })
})

test('a plain note keeps horizontal rules, code, nested and later headings', async () => {
  for (const body of ['---\n一段话\n---\n末尾', '~~~md\n# 示例\n~~~', '## 小节\n# 后续标题', '    # 代码', '#include <map>', '第一段\n\n# 后记']) {
    const note = await read(body, '版本 1.0.MD')
    assert.equal(note.title, '版本 1.0')
    assert.equal(note.body, body)
  }
})

test('front matter accepts YAML lists, folded descriptions and comma-separated tags, ignoring site settings', async () => {
  const note = await read('---\n# 源文件\ndescription: >-\n  先测量\n  再优化\ntags:\n  - 2026\n  - true\n  - 2026\nid: mine\nproject: hidden\npublish: true\n---\n# 标题\n\n正文')
  assert.deepEqual(note, { title: '标题', summary: '先测量 再优化', tags: ['2026', 'true'], body: '正文' })
  const meta = await read('---\ntitle: 2026\nsummary: 摘要\ntags: Java, Go，Java\n---\n# 另一个标题')
  assert.deepEqual(meta, { title: '2026', summary: '摘要', tags: ['Java', 'Go'], body: '# 另一个标题' })
})

test('an exported Markdown file round-trips only the editable content without changing whitespace', async () => {
  const fields = { title: '构建 "v2" #1: 本地\\远程 🚀', summary: '第一行\n第二行: #问题', tags: ['C#', 'C++', 'a:b', 'true'] }
  for (const body of ['', '  单行  ', '# 正文里的一级标题\n\n', '\n\n---\ntitle: 示例\n---\n\n~~~js\n\tconst x = 1\n~~~\n\n- [x] 通过\n\n|a|\n|---|\n|b|\n', '![配图](/api/media/a.png)']) {
    const source = markdownSource({ ...fields, body, id: 'private', project: 'private', date: '2000-01-02', pinned: true, featured: true })
    assert.doesNotMatch(source, /private|2000-01-02|pinned|featured/)
    assert.deepEqual(await read(source), { ...fields, body })
  }
})

test('bad files and malformed headers give a reason instead of importing partial content', async () => {
  await assert.rejects(read('hello', 'note.html'), /\.md/)
  await assert.rejects(read('\ufeff \n\t'), /空/)
  await assert.rejects(read(new Uint8Array([0xff, 0xfd, 0xa0])), /UTF-8/)
  await assert.rejects(read('a\0b'), /UTF-8/)
  await assert.rejects(read('---\ntitle: 例子\n正文'), /结束行/)
  await assert.rejects(read('---\ntitle: [open\n---\n正文'), /YAML/)
  await assert.rejects(read('---\ntitle: { data: 1 }\n---\n正文'), /标题/)
  await assert.rejects(read('---\ntags: [[a]]\n---\n正文'), /标签/)
})

test('the file cap allows a full-length Chinese post and the API field limits reject oversize input', async () => {
  const body = '字'.repeat(1_000_000)
  assert.equal((await read(body)).body, body)
  await assert.rejects(read(body + '一'), /100 万/)
  await assert.rejects(read(new Uint8Array(4 * 1024 * 1024 + 1)), /4 MB/)
  await assert.rejects(read('---\nsummary: ' + '字'.repeat(221) + '\n---'), /220/)
  await assert.rejects(read('---\ntags: ' + '字'.repeat(65) + '\n---'), /64/)
  await assert.rejects(read('---\ntags: ' + Array.from({ length: 33 }, (_, i) => 't' + i).join(',') + '\n---'), /32/)
})

test('only local image references in actual Markdown trigger the upload hint', () => {
  assert.equal(hasLocalImages('![画面](./img/01.png)'), true)
  assert.equal(hasLocalImages('![画面][ref]\n\n[ref]: assets/figure.png'), true)
  assert.equal(hasLocalImages('![图片](/api/media/public.png)\n![远程](https://example.com/icon.png)'), false)
  assert.equal(hasLocalImages('~~~md\n![示例](a.png)\n~~~\n\n`![示例](b.png)`'), false)
})

test('image checks locate Markdown references and keep local paths out of network requests', () => {
  const markdown = [
    '~~~md', '![代码](no.png)', '~~~', '', '`![行内](no.png)`',
    '![相对](./assets/a.png)', '![站内](/api/media/sample.png)', '',
    '[![外链](https://img.example/a.png)](https://example.com)', '',
    '![本机][photo]', '', '[photo]: file:///C:/photos/1.png',
  ].join('\n')
  assert.deepEqual(articleImages(markdown), [
    { src: './assets/a.png', alt: '相对', line: 6, local: true },
    { src: '/api/media/sample.png', alt: '站内', line: 7, local: false },
    { src: 'https://img.example/a.png', alt: '外链', line: 9, local: false },
    { src: 'file:///C:/photos/1.png', alt: '本机', line: 11, local: true },
  ])
  for (const path of ['C:\\notes\\img.png', 'http://localhost:3000/a.png', 'file:///D:/notes/img.png']) {
    assert.equal(hasLocalImages('![本机](' + path + ')'), true)
  }
})

test('table pictures use the source row and unquoted Windows paths still need uploading', () => {
  const table = '| 图 | 资料 |\n| --- | --- |\n| ![示意图](./table.png) | ![说明](/public.png) |'
  assert.deepEqual(articleImages(table).map(image => [image.line, image.local]), [[3, true], [3, false]])
  assert.equal(hasLocalImages('![本机](D:\\work dir\\a.jpg)'), true)
  assert.equal(hasLocalImages('![本机](file:///D:/work dir/a.jpg)'), true)
  assert.equal(hasLocalImages('`![示例](D:\\work dir\\a.jpg)`'), false)
})

test('download names work with Windows filenames and long Unicode titles', () => {
  assert.equal(markdownFilename('  索引: a/b?  '), '索引- a-b-.md')
  assert.equal(markdownFilename('CON'), '_CON.md')
  assert.equal(markdownFilename('...'), '未命名.md')
  assert.equal(markdownFilename('🚀'.repeat(120)), '🚀'.repeat(60) + '.md')
})
