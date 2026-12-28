import assert from 'node:assert/strict'
import { test } from 'node:test'
import { articleImages, imageEdit, locateImages, renderMarkdown } from '../app/utils/markdown.ts'

const url = '/api/media/41bbe753-0179-4877-9610-a063035129cb.png'

function positions(body) {
  const images = articleImages(body)
  locateImages(body, images)
  return images
}

function repair(body, index = 0) {
  const image = positions(body)[index]
  assert.ok(image?.target, '图片缺少定位信息 ' + image?.alt)
  const edit = imageEdit(image.target, url)
  const result = body.slice(0, edit.from) + edit.insert + body.slice(edit.to)
  assert.equal(result.slice(edit.start, edit.end), url)
  return result
}

test('同行同名图片只改所选一张，不触碰示例、普通链接和外层链接', () => {
  const source = '![架构 *示意*](<./图 片(2).png> "原图")'
  const before = '~~~md\n' + source + '\n~~~\n\n\\' + source + ' `' + source + '` [下载](<./图 片(2).png>) ' + source + ' ['
  const after = '](/projects/one)'
  const body = before + source + after
  const images = positions(body)
  assert.equal(images.length, 2)
  assert.equal(images[1].line, 5)
  assert.equal(body.split('\n')[4].slice(...images[1].range), source)
  assert.equal(repair(body, 1), before + source.replace('./图 片(2).png', url) + after)
})

test('共享引用、折叠引用和简写引用只替换当前使用处，保留说明和标题', () => {
  const definition = '\n\n[结构]: <figures/空 白图.png> \'查看 "原图" &amp; 下载\''
  const start = '![第一张][结构] [文档][结构] '
  for (const image of ['![结构][结构]', '![结构][]', '![结构]']) {
    const result = repair(start + image + definition, 1)
    assert.equal(result, start + '![结构](' + url + ' "查看 \\"原图\\" &amp; 下载")' + definition)
    assert.deepEqual(articleImages(result).map(item => item.src), ['figures/%E7%A9%BA%20%E7%99%BD%E5%9B%BE.png', url])
    assert.match(renderMarkdown(result).html, /查看 &quot;原图&quot; &amp; 下载/)
  }
})

test('空地址、括号路径、中文、带空格的本机路径和换行标题保留原始语法', () => {
  for (const path of ['', '<>', './a(2).jpg', 'img/a\\(b\\).png', 'file:///D:/旧图.png',
    '<file:///D:/有 空格.png>', 'C:\\项目 目录\\草稿.png', './two words.png', 'https://例子.测试/a.png?v=1#top']) {
    const wrapped = path.startsWith('<')
    assert.equal(repair('![图](' + path + ')'), '![图](' + (wrapped ? '<' + url + '>' : url) + ')')
  }
  const titled = '![图片](./one.png (查看原图))'
  assert.equal(positions(titled)[0].src, './one.png')
  assert.equal(repair(titled), titled.replace('./one.png', url))
  const quote = '> ![旧图](\r\n>   <missing.jpg>\r\n>   "标题")'
  assert.equal(repair(quote), quote.replace('missing.jpg', url))
  const table = '| 图 1 | 图 2 |\n|---|---|\n| ![图](a.jpg) | ![图](b.jpg) |'
  assert.equal(repair(table, 1), table.replace('b.jpg', url))
})

test('跨段定位按原文计算行号，替换改变长度后仍能修下一张', () => {
  const body = '![前](\n  old.png\n  "说明")\n第 4 行 ![后](./last.png)'
  assert.deepEqual(positions(body).map(image => image.line), [1, 4])
  const first = repair(body)
  assert.equal(repair(first, 1), body.replace('old.png', url).replace('./last.png', url))
})

test('只有一处使用的引用直接更新定义，避免无效站内地址留在原文', () => {
  const stale = '/api/media/594023b6-835e-4ab3-b0fc-90b5ca48f2b4.png'
  const text = '![结构 *示意*][图]\n\n[图]: <' + stale + '> "标题"'
  assert.equal(repair(text), text.replace(stale, url))
  assert.equal(repair(text + '\n\n[下载][图]'), text.replace('[图]', '(' + url + ' "标题")') + '\n\n[下载][图]')
})

test('含空格的本地路径修复后保留可选标题', () => {
  for (const path of ['./two words.png', 'images/图片 1.png', 'C:\\Work Space\\示例.png']) {
    assert.equal(repair('![图](' + path + ' "图片标题")'), '![图](' + url + ' "图片标题")')
  }
})

test('复制的文件名含括号时替换完整路径，不把已转义的写法当作缺图', () => {
  const example = '\\![图](./截图 (1).png) 和 `![图](./截图 (1).png)` '
  assert.deepEqual(positions(example), [])
  for (const path of ['./截图 (1).png', 'images/setup (2).png', 'C:\\My Docs\\图 (1).png',
    'file:///D:/My Folder/图 (1).png', './Windows (2025)/Photos/图 (副本).png']) {
    const markdown = example + '[![图](' + path + ' "查看 (原图)")](./doc)'
    assert.equal(positions(markdown).length, 1)
    assert.equal(repair(markdown), example + '[![图](' + url + ' "查看 (原图)")](./doc)')
  }
})

test('同一个地址用在不同引用定义和行内图片中，逐一修复不会残留失效地址', () => {
  const old = '/api/media/5a695d57-1384-4c0f-a08c-2e58e1222ad5.png'
  const source = '![一][甲] ![二][乙] ![三](' + old + ')\n\n[甲]: <' + old + '> "一"\n[乙]: ' + old + ' "二"'
  const first = repair(source)
  assert.equal(first, source.replace('<' + old + '>', '<' + url + '>'))
  const second = repair(first, 1)
  assert.equal(second, first.replace('[乙]: ' + old, '[乙]: ' + url))
  assert.equal(repair(second, 2), source.replaceAll(old, url))
})
