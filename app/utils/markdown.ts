import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js/lib/core'
import java from 'highlight.js/lib/languages/java'
import typescript from 'highlight.js/lib/languages/typescript'
import javascript from 'highlight.js/lib/languages/javascript'
import sql from 'highlight.js/lib/languages/sql'
import yaml from 'highlight.js/lib/languages/yaml'
import go from 'highlight.js/lib/languages/go'
import bash from 'highlight.js/lib/languages/bash'
import json from 'highlight.js/lib/languages/json'

for (const [name, language] of Object.entries({ java, typescript, javascript, sql, yaml, go, bash, json })) {
  hljs.registerLanguage(name, language)
}

// Keep user-supplied HTML disabled in both the editor and the public reading view.
const md = new MarkdownIt({ html: false, linkify: false, breaks: false })
md.renderer.rules.fence = (tokens, index) => {
  const token = tokens[index]!
  const name = token.info.trim().split(/\s+/)[0] || 'text'
  const code = hljs.getLanguage(name)
    ? hljs.highlight(token.content, { language: name, ignoreIllegals: true }).value
    : md.utils.escapeHtml(token.content)
  return `<div class="code-block">
    <div class="code-label"><span>${md.utils.escapeHtml(name)}</span><button type="button" data-copy>复制代码</button></div>
    <pre><code>${code}</code></pre>
  </div>`
}
md.renderer.rules.table_open = () => '<div class="table-scroll"><table>'
md.renderer.rules.table_close = () => '</table></div>'

export function renderMarkdown(body: string) {
  const env = {}
  const tokens = md.parse(body, env)
  const headings: { id: string, title: string }[] = []
  tokens.forEach((token, index) => {
    if (token.type !== 'heading_open' || token.tag !== 'h2') return
    const id = 'section-' + (headings.length + 1)
    token.attrSet('id', id)
    const title = tokens[index + 1]?.children?.map(child => child.content).join('') || ''
    headings.push({ id, title })
  })
  return { html: md.renderer.render(tokens, md.options, env), headings }
}
