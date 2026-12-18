import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatMarkdown as format, markdownTable } from '../app/utils/formatMarkdown.ts'
import { nextListItem, renderMarkdown } from '../app/utils/markdown.ts'

function formatMarkdown(text, ...args) {
  const { from, to, insert, start, end } = format(text, ...args)
  return { body: text.slice(0, from) + insert + text.slice(to), start, end }
}

test('subheadings do not renumber existing section links or include headings inside code', () => {
  const { headings, html } = renderMarkdown('## 先看 **索引**\n### `Term` 查询\n~~~\n## 示例\n~~~\n## 写入')
  assert.deepEqual(headings.map(h => [h.id, h.title]), [
    ['section-1', '先看 索引'], ['section-1-1', 'Term 查询'], ['section-2', '写入'],
  ])
  assert.match(html, /<h3 id="section-1-1">/)
})

test('unknown code languages are escaped and JavaScript aliases keep highlighting', () => {
  const { html } = renderMarkdown('~~~<script>\n<img onerror=x>\n~~~\n\n~~~js\nconst code = 3\n~~~')
  assert.doesNotMatch(html, /<script>|<img /)
  assert.match(html, /&lt;img onerror=x&gt;/)
  assert.match(html, /hljs-keyword/)
})

test('line numbers keep blank lines and multiline highlighting out of copied code', () => {
  const code = '/* first\n   second */\n\nconst value = 3;\n'
  const { html } = renderMarkdown('~~~js\n' + code + '~~~')
  assert.match(html, /data-wrap aria-pressed="true"/)
  assert.deepEqual([...html.matchAll(/data-n="(\d+)"/g)].map(match => match[1]), ['1', '2', '3', '4'])
  assert.equal(html.match(/<code>([\s\S]+?)<\/code>/)[1].replace(/<[^>]*>/g, ''), code)
})

test('image zoom preserves escaped descriptions and leaves linked images clickable', () => {
  const { html } = renderMarkdown('![图 "一" <示例>](flow.png)\n\n[![仓库](repo.png)](https://example.com)')
  assert.equal(html.match(/data-zoom/g)?.length, 1)
  assert.match(html, /alt="图 &quot;一&quot; &lt;示例&gt;"/)
  assert.match(html, /<a href="https:\/\/example.com"><img src="repo.png" alt="仓库"><\/a>/)
})

test('sharing uses readable prose and the first uploaded image, ignoring fenced examples and external images', () => {
  const path = '/api/media/75c0cba1-6dbb-4d3f-ac78-f85e9663ca2f.png'
  const { cover, excerpt } = renderMarkdown([
    '## 标题', '~~~md\n![示例](' + path + ')\n~~~', '![外链](https://example.org/img.png)',
    '用 **倒排索引** 做 [搜索](https://example.org)。\n试试 `Map`。', '![结构图](' + path + ')', '第二段',
  ].join('\n\n'))
  assert.equal(excerpt, '用 倒排索引 做 搜索。 试试 Map。')
  assert.deepEqual(cover, { src: path, alt: '结构图' })
})

test('a code-only post has no automated excerpt and private or untrusted paths cannot supply a cover', () => {
  const { excerpt, cover } = renderMarkdown('~~~sh\nsample\n~~~\n\n![图](/api/admin/project)\n![图](//example.org/pixel.gif)')
  assert.equal(excerpt, '')
  assert.equal(cover, undefined)
  assert.equal(renderMarkdown('长'.repeat(200)).excerpt.length, 160)
})

test('inline formatting preserves selected text and can be toggled off', () => {
  const first = formatMarkdown('中文示例', 2, 4, 'bold')
  assert.equal(first.body, '中文**示例**')
  assert.equal(first.body.slice(first.start, first.end), '示例')
  const plain = formatMarkdown(first.body, first.start, first.end, 'bold')
  assert.deepEqual(plain, { body: '中文示例', start: 2, end: 4 })
  const link = formatMarkdown('引用', 0, 2, 'link')
  assert.equal(link.body.slice(link.start, link.end), 'https://')
})

test('Chinese text supports italic within a word and in combination with bold', () => {
  const italic = formatMarkdown('用索引测试', 1, 3, 'italic')
  assert.match(renderMarkdown(italic.body).html, /用<em>索引<\/em>测试/)
  const both = formatMarkdown('**索引**', 2, 4, 'italic')
  assert.match(renderMarkdown(both.body).html, /<em><strong>索引<\/strong><\/em>/)
  assert.equal(formatMarkdown(both.body, both.start, both.end, 'italic').body, '**索引**')
})

test('block tools preserve neighboring lines and handle multiline selections', () => {
  const text = '开头\n苹果\n梨\n结尾'
  const list = formatMarkdown(text, 3, 8, 'ordered')
  assert.equal(list.body, '开头\n1. 苹果\n2. 梨\n结尾')
  assert.equal(formatMarkdown(list.body, list.start, list.end, 'list').body, '开头\n- 苹果\n- 梨\n结尾')
  assert.equal(formatMarkdown(list.body, list.start, list.end, 'ordered').body, text)
  assert.equal(formatMarkdown('## 一节', 4, 4, 'h3').body, '### 一节')
  assert.equal(formatMarkdown('前后', 1, 1, 'fence', 'java').body, '前\n~~~java\n代码\n~~~\n后')
})

test('Tab inserts a tab at the caret and Shift+Tab removes one level', () => {
  assert.deepEqual(formatMarkdown('左右', 1, 1, 'indent'), { body: '左\t右', start: 2, end: 2 })
  assert.deepEqual(formatMarkdown('左\t右', 2, 2, 'outdent'), { body: '左右', start: 1, end: 1 })
  assert.deepEqual(formatMarkdown('    文字', 2, 2, 'outdent'), { body: '文字', start: 0, end: 0 })
  assert.deepEqual(formatMarkdown('文字', 1, 1, 'outdent'), { body: '文字', start: 1, end: 1 })
})

test('block indentation preserves partial selections and excludes an unselected next line', () => {
  const text = '开头\n甲乙\n丙\n结尾'
  const edit = formatMarkdown(text, 4, 8, 'indent')
  assert.deepEqual(edit, { body: '开头\n\t甲乙\n\t丙\n结尾', start: 5, end: 10 })
  assert.deepEqual(formatMarkdown(edit.body, edit.start, edit.end, 'outdent'), { body: text, start: 4, end: 8 })
  assert.equal(formatMarkdown('  甲\n\t乙\n    丙', 0, 12, 'outdent').body, '甲\n乙\n丙')
})

test('heading and strike tools toggle without adding deeper levels to the outline', () => {
  const heading = formatMarkdown('## 参数', 0, 5, 'h5')
  assert.equal(heading.body, '##### 参数')
  assert.equal(formatMarkdown(heading.body, heading.start, heading.end, 'paragraph').body, '参数')
  const strike = formatMarkdown('旧版接口', 0, 2, 'strike')
  assert.equal(formatMarkdown(strike.body, strike.start, strike.end, 'strike').body, '旧版接口')
  const { html, headings } = renderMarkdown(heading.body + '\n\n' + strike.body)
  assert.deepEqual(headings, [])
  assert.match(html, /<h5>参数<\/h5>/)
  assert.match(html, /<s>旧版<\/s>接口/)
})

test('divider keeps selected text and separates paragraphs without creating headings', () => {
  const edit = formatMarkdown('首段末段', 0, 2, 'divider')
  assert.deepEqual(edit, { body: '首段\n\n---\n\n末段', start: 9, end: 9 })
  assert.equal(renderMarkdown(edit.body).html.trim(), '<p>首段</p>\n<hr>\n<p>末段</p>')
  assert.deepEqual(formatMarkdown('段落\n\n下文', 2, 2, 'divider'), { body: '段落\n\n---\n\n下文', start: 9, end: 9 })
})

test('tasks preserve nesting, switch list styles and toggle selected items together', () => {
  const source = '1. 设计\n  - [x] 开发\n  - 发布'
  const edit = (text, action) => formatMarkdown(text, 0, text.length, action).body
  const tasks = edit(source, 'task')
  assert.equal(tasks, '- [ ] 设计\n  - [x] 开发\n  - [ ] 发布')
  assert.equal(edit('- [X]', 'done'), '- [ ] ')
  const checked = edit(tasks, 'done')
  assert.equal(checked, '- [x] 设计\n  - [x] 开发\n  - [x] 发布')
  assert.equal(edit(checked, 'done'), '- [ ] 设计\n  - [ ] 开发\n  - [ ] 发布')
  assert.equal(edit(checked, 'list'), '- 设计\n  - 开发\n  - 发布')
  assert.equal(edit(tasks, 'task'), '设计\n  开发\n  发布')
  assert.deepEqual(formatMarkdown('', 0, 0, 'task'), { body: '- [ ] ', start: 6, end: 6 })
})

test('only task markers in lists produce read-only checkboxes, keeping inline formatting and escaping HTML', () => {
  const { html } = renderMarkdown('- [ ] **待办**\n- [X] 完成 <script>\n- \\[x] 普通条目\n\n[x] 普通段落\n\n~~~\n- [x] 代码\n~~~')
  assert.equal(html.match(/type="checkbox" disabled/g)?.length, 2)
  assert.equal(html.match(/ checked /g)?.length, 1)
  assert.match(html, /<strong>待办<\/strong>/)
  assert.match(html, /完成 &lt;script&gt;/)
  assert.match(html, /\[x\] 普通条目/)
  assert.match(html, /- \[x\] 代码/)
})

test('blank tables select their first header and pasted cells preserve pipes, backslashes and empty columns', () => {
  const edit = formatMarkdown('前文后文', 2, 2, 'table', markdownTable(2, 1))
  assert.equal(edit.body, '前文\n\n| 列 1 | 列 2 |\n| --- | --- |\n|  |  |\n\n后文')
  assert.equal(edit.body.slice(edit.start, edit.end), '列 1')
  const table = markdownTable(3, 1, [['名称', '路径', '备注'], ['A|B', 'C:\\test\\']])
  const { html } = renderMarkdown(table)
  assert.equal(html.match(/<td>/g)?.length, 3)
  assert.match(html, /<td>A\|B<\/td>/)
  assert.ok(html.includes('<td>C:\\test\\</td>'))
  assert.match(html, /<td><\/td>/)
})

test('Enter continues real list items, resets tasks and exits an empty item without touching code', () => {
  const next = body => nextListItem(body, body.length)
  assert.equal(next('- [x] 写文章').insert, '\n- [ ] ')
  assert.equal(next('9. 记录').insert, '\n10. ')
  assert.equal(next('- 项目\n  * 记录').insert, '\n  * ')
  assert.deepEqual(next('- [ ] '), { from: 0, to: 6, insert: '', start: 0, end: 0 })
  assert.equal(next('~~~yaml\n- name: test'), undefined)
  assert.equal(next('    - example'), undefined)
  assert.equal(nextListItem('1. 记录', 4), undefined)
})
