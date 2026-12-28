import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatMarkdown as format, markdownLink, markdownTable } from '../app/utils/formatMarkdown.ts'
import { alertTitles, articleImages, articleParts, nextListItem, renderMarkdown, siteLinkPath } from '../app/utils/markdown.ts'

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

test('public section links survive inserted headings, normalize titles and avoid collisions', () => {
  const body = '## 先看 **索引**\n### `Term` 查询\n## 先看 索引\n## 先看 索引-2\n## 先看 索引\n## ☆\n## ☆\n~~~\n## 示例\n~~~\n#### 不入目录'
  assert.doesNotMatch(renderMarkdown(body).html, /section-copy/)
  const links = text => [...renderMarkdown(text, { sectionLinks: true }).html.matchAll(/id="heading-([^"]+)"/g)].map(match => match[1])
  assert.deepEqual(links(body), ['先看-索引', 'term-查询', '先看-索引-2', '先看-索引-2-2', '先看-索引-3', 'untitled', 'untitled-2'])
  assert.deepEqual(links('## 新章节\n' + body).slice(1), links(body))
  assert.deepEqual(links('## " onclick="x <tag> & <文本>'), ['onclick-x-tag-文本'])
  assert.match(renderMarkdown(body, { sectionLinks: true }).html, /<h3 id="section-1-1">.*<button [^>]*id="heading-term-查询"/)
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

test('正文只为站内静态图片提供不同宽度，分享和链接保留原始地址', () => {
  const photo = '/api/media/75c0cba1-6dbb-4d3f-ac78-f85e9663ca2f.jpg'
  const diagram = photo.replace('.jpg', '.png')
  const gif = photo.replace('.jpg', '.gif')
  const { html, cover } = renderMarkdown([
    '![开篇](' + photo + ')', '[![架构图][id]](/projects)', '[id]: ' + diagram,
    '![动图](' + gif + ')', '![外链](https://example.org' + diagram + ')', '![自定义](' + diagram + '?v=2)',
  ].join('\n\n'))
  const pictures = html.match(/<img [^>]+>/g)
  assert.deepEqual(cover, { src: photo, alt: '开篇' })
  assert.ok(pictures[0].includes('src="' + photo + '"'))
  for (const width of [320, 800, 1280, 1920]) {
    assert.ok(pictures[0].includes(photo + '?w=' + width + ' ' + width + 'w'))
  }
  assert.doesNotMatch(pictures[0], /loading="lazy"/)
  assert.match(pictures[1], /loading="lazy".*\.png\?w=320 320w/)
  assert.match(pictures[2], /loading="lazy"/)
  for (const img of pictures.slice(2)) assert.doesNotMatch(img, /srcset|sizes=/)
  const late = renderMarkdown('段落\n\n'.repeat(20) + '![最后的配图](' + diagram + ')')
  assert.match(late.html, /loading="lazy"/)
})

test('提前预留站内图片高度，不把小图标成更大尺寸', () => {
  const src = '/api/media/75c0cba1-6dbb-4d3f-ac78-f85e9663ca2f.png'
  const render = width => renderMarkdown('![示意图](' + src + ')', { imageSizes: { [src]: { width, height: 90 } } }).html
  assert.match(render(160), /width="160" height="90"/)
  assert.doesNotMatch(render(160), /srcset=/)
  const html = render(640)
  assert.ok(html.includes('srcset="' + src + '?w=320 320w, ' + src + ' 640w"'))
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

test('a picked link keeps title punctuation literal and leaves the caret after the link', () => {
  const title = '接口 [v2]、*标记*、a_b 与 C:\\src'
  const value = markdownLink(title, '/articles/article-v2')
  const result = formatMarkdown('选择下文', 0, 2, 'link', value)
  assert.equal(result.body, value + '下文')
  assert.equal(result.start, value.length)
  assert.equal(result.end, value.length)
  assert.ok(renderMarkdown(value).html.includes('<a href="/articles/article-v2">' + title + '</a>'))
})

test('only site detail URLs are checked, independent of domain, query and fragment', () => {
  const path = href => siteLinkPath(href, 'http://127.0.0.1:3000', 'https://blog.example')
  for (const href of ['/articles/a', 'a', './a?mode=1', '/articles/a/#章节', 'http://127.0.0.1:3000/articles/a',
    'https://blog.example/articles/a?from=x#section']) assert.equal(path(href), '/articles/a')
  assert.equal(path('../projects/needle'), '/projects/needle')
  assert.equal(path('/series/section-1'), '/series/section-1')
  for (const href of ['', '#章节', '?from=x', '/about', '/articles', '/articles/a/b', '/api/admin/articles',
    'https://blog.example.org/articles/a', 'https://blog.example@outside.example/projects/x', '//outside.example/series/test',
    'mailto:hi@example.com', 'https://[']) assert.equal(path(href), undefined)
})

test('link positions keep the exact typed address with Chinese anchors and repeated labels', () => {
  const body = '[**文档**](/articles/p#新章节) [文档](</articles/p#另一节> "备注") [文档][ref] <https://blog.example/articles/q> [再引](https://blog.example/articles/q)'
  const { links } = articleParts(body + '\n\n[ref]: /articles/p')
  assert.deepEqual(links.map(link => body.slice(...link.range)), [
    '/articles/p#新章节', '/articles/p#另一节', '[文档]', 'https://blog.example/articles/q', 'https://blog.example/articles/q',
  ])
  assert.ok(links[3].range[1] < links[4].range[0])
})

test('link navigation skips escaped examples and images and follows wrapped destinations and titles', () => {
  const path = '/articles/a'
  const first = '![图](' + path + ') \\[图](' + path + ') [图](' + path + ')'
  const rows = [first, '[换行](', '  ' + path, '  "标题")', '[![封面](/uploads/a.png)](/articles/b)']
  const { links } = articleParts(rows.join('\n'))
  assert.deepEqual(links.map(link => link.line), [1, 3, 5])
  assert.equal(links[0].range[0], first.lastIndexOf(path))
  for (const link of links) assert.equal(rows[link.line - 1].slice(...link.range), link.href)
})

test('publication finds real links and source ranges inside paragraphs, quotes and tables', () => {
  const rows = [
    '`[示例](/articles/wrong)` [甲](/articles/a) 与 [乙](/articles/a)',
    '![图片](/projects/ignored) [项目][ref]',
    '',
    '> [**专栏**](/series/s?ref=2#top)',
    '',
    '| 名称 | 地址 |', '| --- | --- |', '| [一](/articles/c) | [二](/articles/d) |',
    '',
    '~~~md', '[代码块](/series/ignored)', '~~~',
    '',
    '[ref]: /projects/rill',
  ]
  const { links } = articleParts(rows.join('\r\n'))
  assert.deepEqual(links.map(item => [item.line, item.label, item.href]), [
    [1, '甲', '/articles/a'], [1, '乙', '/articles/a'], [2, '项目', '/projects/rill'],
    [4, '专栏', '/series/s?ref=2#top'], [8, '一', '/articles/c'], [8, '二', '/articles/d'],
  ])
  assert.ok(links[0].range[1] < links[1].range[0])
  for (const link of links) assert.equal(rows[link.line - 1].slice(...link.range), link.line === 2 ? '[项目]' : link.href)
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

test('diagram templates and selected source stay editable and outside article metadata', () => {
  for (const kind of ['flowchart', 'sequence', 'architecture', 'er', 'class']) {
    const { body, start, end } = formatMarkdown('', 0, 0, 'diagram', kind)
    assert.equal(body, '~~~mermaid\n' + body.slice(start, end) + '\n~~~')
    assert.match(renderMarkdown(body).html, /<figure class="diagram">/)
  }
  const source = 'flowchart TD\n  A["<img src=x>"] --> B\n  %% ![假图片](file:/c/test.png)'
  const { body, start, end } = formatMarkdown(source, 0, source.length, 'diagram', 'flowchart')
  assert.equal(body.slice(start, end), source)
  const { html, headings, excerpt } = renderMarkdown(body + '\n\n## 说明\n\n操作流程')
  assert.doesNotMatch(html, /<img src=x>/)
  assert.match(html, /&lt;img src=x&gt;/)
  assert.deepEqual(articleImages(body), [])
  assert.equal(excerpt, '操作流程')
  assert.deepEqual(headings.map(h => h.id), ['section-1'])
})

test('inline and display math preserve TeX, escape markup and leave literal text and fences alone', () => {
  const inline = formatMarkdown('时间 O(n) 结束', 3, 7, 'formula', 'inline')
  assert.equal(inline.body, '时间 $O(n)$ 结束')
  assert.equal(inline.body.slice(inline.start, inline.end), 'O(n)')
  const display = formatMarkdown('前后', 1, 1, 'formula', 'block')
  assert.equal(display.body, '前\n\n$$\n' + display.body.slice(display.start, display.end) + '\n$$\n\n后')
  const { html } = renderMarkdown(inline.body + '\n\n' + display.body + '\n\n$$a < b$$')
  assert.match(html, /<span class="formula">O\(n\)<\/span>/)
  assert.match(html, /<div class="formula">\\sum_.*\\frac/)
  assert.match(html, /<div class="formula">a &lt; b<\/div>/)
  assert.match(renderMarkdown('~~~math\nx^2\n~~~').html, /<div class="formula">x\^2<\/div>/)
  const literals = '单价 $5 和 $8，\\$v\\$，`$v$`。\n\n~~~js\nconst price = "$x$"\n~~~'
  assert.doesNotMatch(renderMarkdown(literals).html, /class="formula"/)
})

test('alerts support Chinese labels, multi-paragraph selections and normal Markdown without changing quotes', () => {
  for (const [type, label] of Object.entries(alertTitles)) {
    const content = '**一**\n\n二'
    const { body } = formatMarkdown(content, 0, content.length, 'alert', type)
    assert.match(body, /^> \[![A-Z]+\]\n> \*\*一\*\*\n> \n> 二/)
    const { html } = renderMarkdown(body)
    assert.ok(html.includes('markdown-alert-' + type))
    assert.ok(html.includes('markdown-alert-title">' + label + '</p>'))
    assert.match(html, /<strong>一<\/strong>/)
    assert.match(html, /<p>二<\/p>/)
  }
  assert.match(renderMarkdown('> [!other]\n> 文字').html, /<blockquote>/)
  assert.match(renderMarkdown('~~~md\n> [!TIP]\n> 示例\n~~~').html, /<pre/)
  assert.equal(articleImages('> [!note]\n> ![图](file:/tmp/x.png)')[0].line, 2)
})

test('publication uses the renderer tokens, preserving absolute lines, table cells and same-line occurrences', () => {
  const body = [
    '> [!NOTE]', '> 估算 $p$。', '> 计算 $\\alpha$。',
    '', '~~~MeRmAiD graph', 'flowchart TD', '  A --> B[示例', '~~~', '',
    '$$x^2$$', '', '$$', 'a+b', '\\bad', '$$', '',
    '```math', 'x^2', '```', '',
    '| 左 | 右 |', '|---|---|', '| `$\\bad$` $\\bad$ | $\\bad$ |',
  ]
  const { diagrams, formulas } = articleParts(body.join('\r\n'))
  assert.deepEqual(diagrams, [{ line: 6, source: 'flowchart TD\n  A --> B[示例\n' }])
  assert.deepEqual(formulas.map(x => x.line), [2, 3, 10, 13, 18, 23, 23])
  assert.deepEqual(formulas.slice(-2).map(x => x.range[0]),
    [body[22].indexOf('$\\bad$', 6) + 1, body[22].lastIndexOf('$\\bad$') + 1])
})

test('code examples, escaped text and prices do not count as publication issues', () => {
  const body = '````md\n~~~mermaid\nwrong\n~~~\n$\\bad$\n````\n\n`$ignored$`，单价 $5 和 $8，\\$x\\$。'
  assert.deepEqual(articleParts(body), { images: [], diagrams: [], formulas: [], links: [] })
  const price = '价格 $5 和 $9，示例 `$\\bad$`，计算 $9+2$。'
  assert.deepEqual(articleParts(price).formulas.map(item => item.source), ['9+2'])
  assert.ok(renderMarkdown(price).html.includes('<code>$\\bad$</code>'))
  const text = '`跨行\n代码` 后 $\\bad$\n第二段 $x$ 和 $a\n+b$ ![图](./test.png)'
  const { images, formulas } = articleParts(text)
  assert.deepEqual(formulas.map(item => item.line), [2, 3, 3])
  assert.equal(images[0].line, 4)
})

test('source selection skips escaped examples and keeps paired backslashes', () => {
  const body = String.raw`\$\bad$ 和 $\bad$，\\$x$`
  const { formulas } = articleParts(body)
  assert.deepEqual(formulas.map(f => f.range[0]), [body.lastIndexOf('$\\bad$') + 1, body.indexOf('$x$') + 1])
})

test('an unterminated diagram or display formula points back to the opening delimiter', () => {
  for (const [marker, kind, text] of [['~~~', 'diagrams', 'mermaid\nflowchart TD'], ['```', 'formulas', 'math\na+b'], ['$$', 'formulas', '\na+b']]) {
    const parts = articleParts('说明\n\n' + marker + text)
    assert.equal(parts[kind][0].line, 3)
    assert.equal(parts[kind][0].unclosed, marker)
  }
  for (const suffix of ['', '\n']) {
    assert.equal(articleParts('~~~mermaid\nA --> B~~~' + suffix).diagrams[0].unclosed, '~~~')
  }
  for (const empty of ['$$$$', '> $$ $$', '$$\n$$', '~~~math\n~~~']) {
    const formula = articleParts(empty).formulas[0]
    assert.equal(formula.unclosed, undefined)
    assert.equal(formula.source.trim(), '')
  }
})
