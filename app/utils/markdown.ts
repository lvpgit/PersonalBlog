import MarkdownIt from 'markdown-it'
import { alert } from '@mdit/plugin-alert'
import { tex } from '@mdit/plugin-tex'
import hljs from 'highlight.js/lib/core'
import java from 'highlight.js/lib/languages/java'
import typescript from 'highlight.js/lib/languages/typescript'
import javascript from 'highlight.js/lib/languages/javascript'
import sql from 'highlight.js/lib/languages/sql'
import yaml from 'highlight.js/lib/languages/yaml'
import go from 'highlight.js/lib/languages/go'
import bash from 'highlight.js/lib/languages/bash'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import css from 'highlight.js/lib/languages/css'
import xml from 'highlight.js/lib/languages/xml'
import type { ArticleDetail } from './notebook'
import type { PictureReference } from './pictureChecks'
import { responsiveImage, uploadPath } from './responsiveImage.js'

const languages = { java, typescript, javascript, python, go, sql, bash, json, yaml, css, xml }
for (const [name, language] of Object.entries(languages)) hljs.registerLanguage(name, language)
hljs.registerAliases('vue', { languageName: 'xml' })
export const codeLanguages = ['text', ...Object.keys(languages), 'html', 'vue']

export const katexOptions = { trust: false, maxSize: 20 }
export const mermaidOptions = { startOnLoad: false, securityLevel: 'stricter' } as const
const fenceLanguage = (info: string) => info.trim().split(/\s+/, 1)[0] || 'text'

export const alertTitles: Record<string, string> = {
  note: '说明', tip: '技巧', important: '重要', warning: '警告', caution: '危险',
}

// 编辑器和读者页共用渲染规则，文章中的原始 HTML 只作为文本显示。
const md = new MarkdownIt({ html: false, linkify: false, breaks: false })
md.use(alert, {
  titleRender: (tokens, index) =>
    '<p class="markdown-alert-title">' + alertTitles[tokens[index]!.content.toLowerCase()] + '</p>\n',
})

md.renderer.rules.fence = md.renderer.rules.code_block = (tokens, index) => {
  const token = tokens[index]!
  const name = fenceLanguage(token.info)
  if (name.toLowerCase() === 'mermaid') {
    return `<figure class="diagram">
      <figcaption><span>Mermaid</span>
        <button type="button" data-source aria-pressed="false">查看源码</button>
        <button type="button" data-copy>复制源码</button>
      </figcaption>
      <pre tabindex="0"><code>${md.utils.escapeHtml(token.content)}</code></pre>
      <button type="button" data-zoom aria-haspopup="dialog"><img alt="Mermaid 图表"><span>放大查看</span></button>
    </figure>`
  }
  const code = hljs.getLanguage(name)
    ? hljs.highlight(token.content, { language: name, ignoreIllegals: true }).value
    : md.utils.escapeHtml(token.content)
  const count = token.content.replace(/\n$/, '').split('\n').length
  // 行号随源码行定位，折行后仍然对齐，复制时只包含源码。
  let line = 0
  const numbered = code.replace(/^/gm, () =>
    line < count ? `<span class="line-no" data-n="${++line}" aria-hidden="true"></span>` : '')
  const fold = count > 16
  return `<div class="code-block wrapped${fold ? ' folded' : ''}">
    <div class="code-label">
      <span>${md.utils.escapeHtml(name)}</span>
      <button type="button" data-wrap aria-pressed="true">自动换行</button>
      <button type="button" data-copy>复制代码</button>
    </div>
    <pre tabindex="0" style="--digits: ${Math.max(2, String(count).length)}ch"><code>${numbered}</code></pre>
    ${fold ? `<button type="button" data-fold="${count}" aria-expanded="false">展开全部 ${count} 行</button>` : ''}
  </div>`
}
// 先输出可读的纯文本，按需在正文中排版公式和图表。
md.use(tex, {
  mathFence: true,
  render(source, display) {
    const tag = display ? 'div' : 'span'
    return '<' + tag + ' class="formula">' + md.utils.escapeHtml(source.trim()) + '</' + tag + '>'
  },
})

// 金额后的代码示例可能也含 $，不让公式跨过反引号。
md.inline.ruler.before('math_inline_dollar', 'currency', (state, silent) => {
  if (state.src[state.pos] !== '$' || !/^\$\d[^$`]*`/.test(state.src.slice(state.pos))) return false
  if (!silent) state.pending += '$'
  state.pos++
  return true
})

const image = md.renderer.rules.image!
md.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const html = image(tokens, index, options, env, renderer)
  // 保留作者设置的图片链接，不在链接内嵌套按钮。
  if (tokens[index]!.level > 0) return html
  return `<button type="button" data-zoom aria-haspopup="dialog">${html}<span>放大查看</span></button>`
}
md.renderer.rules.list_item_open = (tokens, index, options, env, renderer) => {
  const paragraph = tokens[index + 2]
  const first = paragraph?.children?.[0]
  const marker = paragraph?.content.match(/^\[([ xX])\](?:\s+|$)/)
  if (!marker || first?.type !== 'text' || tokens[index + 1]?.type !== 'paragraph_open') {
    return renderer.renderToken(tokens, index, options)
  }
  first.content = first.content.slice(marker[0].length)
  const checked = marker[1] !== ' '
  tokens[index]!.attrSet('class', 'task-item')
  const box = checked ? 'checked aria-label="已完成"' : 'aria-label="待完成"'
  return renderer.renderToken(tokens, index, options) + `<input type="checkbox" disabled ${box}>`
}
md.renderer.rules.table_open = () => '<div class="table-scroll"><table>'
md.renderer.rules.table_close = () => '</table></div>'

export interface ArticleImage extends SourcePosition {
  src: string
  alt: string
  local: boolean
  target?: ImageTarget
}

export interface SourcePosition {
  line: number
  range?: [number, number]
}

export interface MarkdownLink extends SourcePosition {
  href: string
  label: string
}

export function sitePath(href: string, origin: string, siteOrigin: string) {
  const base = origin + '/articles/'
  if (!href || /^[?#]/.test(href) || !URL.canParse(href, base)) return
  const url = new URL(href, base)
  if (url.origin !== origin && url.origin !== siteOrigin) return
  return url.pathname
}

export function siteLinkPath(href: string, origin: string, siteOrigin: string) {
  const path = sitePath(href, origin, siteOrigin)?.replace(/\/$/, '')
  if (path && /^\/(articles|projects|series)\/[a-z0-9-]{1,64}$/.test(path)) return path
}

export function internalLinks(links: MarkdownLink[], origin: string, siteOrigin: string) {
  const counts = new Map<string, number>()
  return links.flatMap(link => {
    const path = siteLinkPath(link.href, origin, siteOrigin)
    if (!path) return []
    const occurrence = (counts.get(path) ?? 0) + 1
    counts.set(path, occurrence)
    return [{ ...link, path, occurrence }]
  })
}

// 已发布的链接可能已在草稿里移动或被改掉。只在可以对应到原引用时选中。
export function locateReference(body: string, published: string, path: string, occurrence: number, origin: string, site: string) {
  const links = (text: string) => internalLinks(articleParts(text).links, origin, site).filter(link => link.path === path)
  const current = links(body)
  if (body === published) return current[occurrence - 1]
  const before = links(published)
  const original = before[occurrence - 1]
  if (!original) return
  const same = (link: MarkdownLink) => link.href === original.href && link.label === original.label
  const matches = current.filter(same)
  if (matches.length !== before.filter(same).length) return
  return matches[before.slice(0, occurrence - 1).filter(same).length]
}

export interface Expression extends SourcePosition {
  source: string
  inline?: boolean
  unclosed?: string
}

// 跳过转义示例和图片的左括号。
function inlineStart(row: string, marker: string, from: number) {
  for (let at = row.indexOf(marker, from); at >= 0; at = row.indexOf(marker, at + 1)) {
    let start = at
    while (row[start - 1] === '\\') start--
    if ((at - start) % 2 === 0 && !(marker[0] === '[' && row[at - 1] === '!')) return at
  }
  return -1
}

// 只在检查副本中补上本机路径缺少的尖括号，仍由 Markdown 解析器排除代码、转义和普通链接。
const bareImage = /(!\[[^\]\n]*\]\([ \t]*)(?=\S)((?:[^()"<>\n]|\([^()\n]*\))+?)(?<![ \t])(?=(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?[ \t]*\))/g

function imageSource(body: string) {
  return body.replace(bareImage, (full, lead: string, path: string) => {
    if (!/[ \t]/.test(path)) return full
    const local = /^(?:file:|[a-z]:[\\/]|\.{1,2}[\\/])/i.test(path)
    if (!local && !/^(?!\/)[^:]+\.(?:jpe?g|png|gif|webp|svg|avif)(?:[?#].*)?$/i.test(path)) return full
    return lead + '<' + path + '>'
  }).replace(/(\]\(\s*<?|\]:\s*<?)file:(?=[\\/])/gi, '$1local-file:')
}

export function articleParts(body: string) {
  const images: ArticleImage[] = []
  const diagrams: Expression[] = []
  const formulas: Expression[] = []
  const links: MarkdownLink[] = []
  const parts = { images, diagrams, formulas, links }
  if (!/\[|<https?:|\$|`{3}|~{3}/i.test(body)) return parts

  const rows = body.split(/\r\n?|\n/)
  const source = imageSource(body)
  let line = 1
  let column = 0

  // 解析器已确认是链接。按原文定位，保留中文锚点和换行，不把图片地址当成链接。
  function locateLink(link: MarkdownLink, from: number, lastLine: number) {
    const row = rows[line - 1]!
    if (row.startsWith('<' + link.label + '>', from)) {
      column = from + link.label.length + 1
      link.range = [from + 1, column]
      return
    }
    const caption = '[' + link.label + ']'
    const at = inlineStart(row, caption, from)
    const marker = /\]\(\s*/g
    marker.lastIndex = from
    for (let match = marker.exec(row); match; match = marker.exec(row)) {
      if (at >= 0 && at + caption.length <= match.index) break
      const wrapped = marker.lastIndex === row.length && line < lastLine
      const text = wrapped ? rows[line]! : row
      const start = wrapped ? text.search(/[^\s>]/) : marker.lastIndex
      const target = md.helpers.parseLinkDestination(text, start, text.length)
      if (!target.ok || md.normalizeLink(target.str) !== link.href) continue
      if (wrapped) line++
      link.line = line
      link.range = text[start] === '<' ? [start + 1, target.pos - 1] : [start, target.pos]
      column = target.pos
      // 地址、可选标题和右括号之间的换行不会产生 softbreak。
      while (line < lastLine && !rows[line - 1]!.includes(')', column)) {
        line++
        column = 0
      }
      return
    }
    if (at >= 0) {
      column = at + caption.length
      link.range = [at, column]
    }
  }

  function add(src: string, alt: string) {
    src = src.replace(/^local-file:/, 'file:')
    const local = !/^(?:https?:\/\/|\/|data:)/i.test(src) || /^(?:https?:)?\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?:[:/]|$)/i.test(src)
    images.push({ src, alt, line, local })
  }
  for (const token of md.parse(source, {})) {
    // 表格中的单元格没有单独的行号，使用所在行的起始位置。
    if (token.map) {
      const [start, end] = token.map
      line = start + 1
      column = 0
      const fence = token.type === 'fence'
      const diagram = fence && fenceLanguage(token.info).toLowerCase() === 'mermaid'
      if (diagram || token.type === 'math_block' || (fence && token.info.trim() === 'math')) {
        // 围栏结束标记须独占一行，解析器会把未闭合的最后一行留在正文内。$$ 可以同行。
        const last = rows[end - 1]!.trimEnd()
        const closed = fence
          ? (!token.content || token.content.endsWith('\n')) && token.content.split('\n').length === end - line
          : last.endsWith('$$') && (end > line || last.slice(0, -2).includes('$$'))
        const items = diagram ? diagrams : formulas
        if (!closed) items.push({ line, source: rows[start]!, unclosed: token.markup })
        else {
          const nextLine = fence || (end > line && rows[start]!.endsWith('$$'))
          items.push({ line: nextLine && token.content.trim() ? line + 1 : line, source: token.content })
        }
      }
    }
    let link: MarkdownLink | undefined
    let linkColumn = 0
    for (const child of token.children ?? []) {
      if (child.type === 'link_open') {
        link = { href: child.attrGet('href')!, label: '', line }
        const start = inlineStart(rows[line - 1]!, child.markup === 'autolink' ? '<' : '[', column)
        linkColumn = start < 0 ? column : start
      } else if (child.type === 'link_close' && link) {
        locateLink(link, line === link.line ? linkColumn : 0, token.map?.[1] ?? line)
        links.push(link)
        link = undefined
      } else if (link) link.label += child.content
      if (child.type.endsWith('break')) {
        line++
        column = 0
      }
      if (child.type === 'code_inline') {
        // 行内代码的换行已被解析器替换成空格，按原文的结束标记更新位置。
        const mark = child.markup
        const row = rows[line - 1]!
        let end = row.indexOf(mark, inlineStart(row, mark, column) + mark.length)
        while (end < 0 && token.map && line < token.map[1]) end = rows[line++]!.indexOf(mark)
        column = end + mark.length
      }
      if (child.type === 'math_inline') {
        const formula: Expression = { line, source: child.content, inline: true }
        const at = inlineStart(rows[line - 1]!, '$' + child.content + '$', column)
        if (at >= 0) {
          formula.range = [at + 1, at + 1 + child.content.length]
          column = formula.range[1] + 1
        } else {
          line += child.content.split('\n').length - 1
          column = 0
        }
        formulas.push(formula)
      }
      if (child.type === 'image') add(child.attrGet('src') ?? '', child.content)
    }
  }
  return parts
}

export function articleImages(body: string) {
  return body.includes('![') ? articleParts(body).images : []
}

// 巡检只传回显示信息。站内原图按规范路径批量核对，内嵌图片不传输数据本身。
export function pictureReference({ line, alt, src, local }: ArticleImage, origin: string, site: string): PictureReference {
  const info = { line, label: alt, path: imagePath(src) }
  if (!src || local) return { ...info, kind: 'local' }
  if (/^data:/i.test(src)) return { ...info, kind: 'embedded', path: '内嵌图片' }
  const path = sitePath(src, origin, site)
  if (!path) return { ...info, kind: 'external', url: src }
  if (uploadPath.test(path)) return { ...info, path, kind: 'upload' }
  return { ...info, kind: 'asset', url: origin + path + new URL(src, origin).search }
}

// 巡检指向发布稿中的第几张图。草稿中只有一处仍能匹配时才随它移动。
export function locatePublishedImage(body: string, published: string, occurrence: number) {
  const before = articleImages(published)
  const original = before[occurrence - 1]
  if (!original) return
  const images = body === published ? before : articleImages(body)
  let selected = original
  if (images !== before) {
    const same = (image: ArticleImage) => image.src === original.src && image.alt === original.alt
    const matches = images.filter(same)
    if (matches.length !== 1 || before.filter(same).length !== 1) return
    selected = matches[0]!
  }
  locateImages(body, images)
  return selected
}

export interface ImageTarget {
  from: number
  to: number
  referenceTitle?: string
}

// 只在检查发现问题时定位。给解析副本中的每个图片起点编号，区分同一行的重名图片、代码和引用。
export function locateImages(body: string, images: ArticleImage[]) {
  const marked = body.replace(/!\[/g, (full, at) => {
    let start = at
    while (body[start - 1] === '\\') start--
    return (at - start) % 2 ? full : '\uE000' + at + '\uE001!['
  })
  const env = {}
  const tokens = md.parse(imageSource(marked), env)
  const state = new md.inline.State(body, md, env, [])
  let index = 0
  let last = 0
  let line = 1

  function locate(at: number, src: string, title = '') {
    const image = images[index++]
    if (!image || !Number.isInteger(at) || image.src !== src.replace(/^local-file:/, 'file:')) return
    line += body.slice(last, at).split(/\r\n?|\n/).length - 1
    last = at
    image.line = line
    const row = body.lastIndexOf('\n', at) + 1
    const suffix = md.helpers.parseLinkLabel(state, at + 1, false) + 1
    if (!suffix) return
    state.pos = at
    md.inline.skipToken(state)
    if (body[suffix] === '(') {
      // 保留尖括号、空白、可选标题及外层链接。空地址在右括号前插入。
      const space = /^[ \t]*(?:\r?\n[ \t>]*)?/.exec(body.slice(suffix + 1))![0]
      const start = suffix + 1 + space.length
      const from = body[start] === '<' ? start + 1 : start
      const dest = md.helpers.parseLinkDestination(body, start, body.length)
      if (!dest.ok && body[from] !== ')') return
      let to = dest.ok ? dest.pos - (from - start) : from
      // 未加尖括号的文件名可能同时包含空格和括号，例如「截图 (1).png」。
      if (from === start && state.pos <= suffix) {
        const raw = body.slice(at).matchAll(bareImage).next().value
        if (raw?.index === 0) to = from + raw[2]!.length
      }
      image.target = { from, to }
    } else {
      // 引用定义还可能属于其他图片或普通链接，仅将选中这处转成行内图片。
      if (state.pos < suffix) return
      image.target = { from: suffix, to: state.pos, referenceTitle: title }
    }
    const { from, to } = image.target
    image.range = state.pos > suffix ? [at - row, state.pos - row] : [from - row, to - row]
  }

  for (const token of tokens) {
    const children = token.children ?? []
    for (const [i, child] of children.entries()) {
      if (child.type === 'image') {
        const marker = /\uE000(\d+)\uE001$/.exec(children[i - 1]?.content ?? '')
        locate(Number(marker?.[1]), child.attrGet('src') ?? '', child.attrGet('title') ?? '')
      }
    }
  }
  // 只更新独用的定义。不同定义可能指向同一张图，按原文位置而非图片地址区分。
  if (!images.some(image => image.target?.referenceTitle !== undefined)) return
  const refs = articleParts(body.replace(/\]:[ \t]*(?:\r?\n[ \t>]*)?<?/g, markDestination))
  const single = new Map<string, ArticleImage | undefined>()
  refs.images.forEach(({ src }, i) => single.set(src, single.has(src) ? undefined : images[i]))
  for (const { href } of refs.links) single.delete(href)
  for (const [src, only] of single) {
    if (only?.target?.referenceTitle === undefined) continue
    const location = markedDestination(body, src)
    if (location && md.normalizeLink(location.src) === only.src) only.target = { from: location.start, to: location.end }
  }
}

export function imagePath(src: string) {
  if (/^data:/i.test(src)) return '内嵌图片'
  const path = src.split(/[?#]/)[0]!.replace(/^((?:https?:)?\/\/)[^/]*@/i, '$1')
  return md.normalizeLinkText(path)
}

export function imageEdit({ from, to, referenceTitle }: ImageTarget, url: string) {
  const title = referenceTitle ? ' "' + referenceTitle.replace(/[\\"]/g, '\\$&').replaceAll('&', '&amp;') + '"' : ''
  const inline = referenceTitle === undefined
  const insert = inline ? url : '(' + url + title + ')'
  const start = inline ? from : from + 1
  return { from, to, insert, start, end: start + url.length }
}

export interface ImageDestination {
  raw: string
  start: number
  end: number
  src: string
  line: number
}

// 给地址加上原文起点，避免中文域名和转义字符被解析器规范化后错位。
function markDestination(lead: string, offset: number) {
  return lead + '/.archive/' + (offset + lead.length) + '/'
}

function markedDestination(body: string, src: string) {
  const marker = /^\/\.archive\/(\d+)\//.exec(src)
  if (!marker) return
  const start = Number(marker[1])
  const angle = body[start - 1] === '<'
  const target = md.helpers.parseLinkDestination(body, angle ? start - 1 : start, body.length)
  if (!target.ok) return
  const end = angle ? target.pos - 1 : target.pos
  return { start, end, src: target.str, raw: body.slice(start, end) }
}

// 在解析副本中标记原文位置，只读取实际渲染的配图。普通链接、代码和未使用的引用定义不参与改写。
export function imageDestinations(body: string) {
  if (!body.includes('![')) return []
  const marked = body.replace(/\][(:][ \t]*(?:\r?\n[ \t>]*)?<?/g, markDestination)
  const locations = new Map<number, ImageDestination>()
  for (const { src, line } of articleImages(marked)) {
    const location = markedDestination(body, src)
    if (location && !locations.has(location.start)) locations.set(location.start, { ...location, line })
  }
  return [...locations.values()].sort((a, b) => a.start - b.start)
}

export function replaceImageDestinations(body: string, edits: Pick<ImageDestination, 'start' | 'end' | 'src'>[]) {
  let from = 0
  let result = ''
  for (const { start, end, src } of edits) {
    result += body.slice(from, start) + src
    from = end
  }
  return result + body.slice(from)
}

export function archiveImages(
  body: string, origin: string, siteOrigin: string, add: (name: string, line: number) => void,
) {
  if (!body.includes('/api/media/')) return body
  const edits = imageDestinations(body).flatMap(({ start, end, src, line }) => {
    const name = uploadPath.exec(sitePath(src, origin, siteOrigin) ?? '')?.[1]
    if (!name) return []
    add(name, line)
    return { start, end, src: 'images/' + name }
  })
  return replaceImageDestinations(body, edits)
}

export function hasLocalImages(body: string) {
  return articleImages(body).some(image => image.local)
}

export function nextListItem(body: string, at: number) {
  if (at < body.length && body[at] !== '\n') return
  const before = body.slice(0, at)
  const line = before.slice(before.lastIndexOf('\n') + 1)
  const prefix = /^([ \t]*)([-+*]|\d+[.)]) +(\[[ xX]\](?: +|$))?/.exec(line)
  if (!prefix) return

  // 只在真正的列表项末尾续写，跳过代码块里的命令、注释等示例。
  const row = before.split('\n').length - 1
  if (!md.parse(before, {}).some(token => token.type === 'list_item_open' && token.map?.[0] === row)) return
  const empty = line === prefix[0]
  const marker = prefix[2]!.replace(/^\d+/, n => String(Number(n) + 1))
  const insert = empty ? '' : '\n' + prefix[1] + marker + (prefix[3] ? ' [ ] ' : ' ')
  const from = empty ? at - line.length : at
  return { from, to: at, insert, start: from + insert.length, end: from + insert.length }
}

export type Chapter = { id: string, title: string, level: 2 | 3 }

// 保留目录使用的数字 id，给公开小节另取一个不随前文增删而改变的分享地址。
function sectionAnchor(title: string, used: Map<string, number>) {
  const slug = title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'untitled'
  let count = used.get(slug) ?? 0
  let key = slug
  while (used.has(key)) key = slug + '-' + ++count
  used.set(slug, count || 1)
  used.set(key, 1)
  return 'heading-' + key
}

md.renderer.rules.heading_close = (tokens, index, options, _, renderer) => {
  const end = renderer.renderToken(tokens, index, options)
  const anchor = tokens[index]!.meta?.anchor
  if (!anchor) return end
  return `<button type="button" class="section-copy" id="${anchor}" title="复制小节链接" aria-label="复制小节链接"></button>` + end
}

export function renderMarkdown(body: string, { sectionLinks = false, imageSizes }: {
  sectionLinks?: boolean
  imageSizes?: ArticleDetail['imageSizes']
} = {}) {
  const env = {}
  const tokens = md.parse(body, env)
  const headings: Chapter[] = []
  const anchors = new Map<string, number>()
  let excerpt = ''
  let cover: { src: string, alt: string } | undefined
  let section = 0
  let subsection = 0
  tokens.forEach((token, index) => {
    // 复用本次解析，忽略代码示例、外链图片及 Markdown 标记。
    if (token.type === 'inline' && token.children) {
      for (const image of token.children) {
        if (image.type !== 'image') continue
        const src = image.attrGet('src') || ''
        if (!uploadPath.test(src)) continue
        // 开篇配图优先显示，后面的图片交给浏览器在接近视口时加载。
        if (cover || index > 7) image.attrSet('loading', 'lazy')
        image.attrSet('decoding', 'async')
        const size = imageSizes?.[src]
        if (size) {
          image.attrSet('width', String(size.width))
          image.attrSet('height', String(size.height))
        }
        const { srcset, sizes } = responsiveImage(src, undefined, size?.width)
        if (srcset && sizes) {
          image.attrSet('sizes', sizes)
          image.attrSet('srcset', srcset)
        }
        cover ??= { src, alt: image.content }
      }
      if (!excerpt && tokens[index - 1]?.type === 'paragraph_open') {
        const text = token.children.map(t => t.type === 'image' ? '' : t.type.endsWith('break') ? ' ' : t.content).join('')
        excerpt = text.replace(/\s+/g, ' ').trim().slice(0, 160)
      }
    }
    if (token.type !== 'heading_open' || (token.tag !== 'h2' && token.tag !== 'h3')) return
    const level = token.tag === 'h2' ? 2 : 3
    // 保留原有的二级标题锚点，插入三级标题不会让旧链接错位。
    if (level === 2) {
      section++
      subsection = 0
    }
    const id = 'section-' + section + (level === 3 ? '-' + ++subsection : '')
    token.attrSet('id', id)
    const title = tokens[index + 1]?.children?.map(child => child.content).join('').trim()
    if (sectionLinks) tokens[index + 2]!.meta = { anchor: sectionAnchor(title || '', anchors) }
    headings.push({ id, level, title: title || '未命名章节' })
  })
  return { html: md.renderer.render(tokens, md.options, env), headings, excerpt, cover }
}
