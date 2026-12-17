const marks = { bold: '**', italic: '*', strike: '~~', inline: '`' }
const headings = { paragraph: '', h2: '## ', h3: '### ', h4: '#### ', h5: '##### ', h6: '###### ' }
type ListFormat = 'list' | 'ordered' | 'task' | 'done'
export type Format = keyof typeof marks | keyof typeof headings | ListFormat
  | 'quote' | 'link' | 'image' | 'fence' | 'divider' | 'table' | 'indent' | 'outdent'

export function markdownTable(columns: number, rows: number, data: string[][] = []) {
  function row(cells: string[]) {
    const values = Array.from({ length: columns }, (_, i) => (cells[i] ?? '').trim().replace(/[\\|]/g, '\\$&'))
    return '| ' + values.join(' | ') + ' |'
  }
  const header = data[0] ?? Array.from({ length: columns }, (_, i) => '列 ' + (i + 1))
  const body = Array.from({ length: rows }, (_, i) => row(data[i + 1] ?? []))
  return [row(header), row(Array(columns).fill('---')), ...body].join('\n')
}

function formatList(lines: string[], action: ListFormat) {
  const items = lines.map(line => {
    const [prefix, indent = '', marker, tick] = /^([ \t]*)(?:([-*+]|\d+[.)])\s+(?:\[([ xX])\](?:\s+|$))?)?/.exec(line)!
    const kind = tick ? 'task' : marker && (marker.length === 1 ? 'list' : 'ordered')
    return { indent, kind, checked: tick?.toLowerCase() === 'x', text: line.slice(prefix.length) }
  })
  const allMatch = items.every(item => action === 'done' ? item.checked : item.kind === action)
  return items.map(({ indent, checked, text }, i) => {
    if (action !== 'done' && allMatch) return indent + text
    if (action === 'ordered') return indent + (i + 1) + '. ' + text
    if (action === 'list') return indent + '- ' + text
    const done = action === 'done' ? !allMatch : checked
    return indent + (done ? '- [x] ' : '- [ ] ') + text
  })
}

export function formatMarkdown(text: string, from: number, to: number, action: Format, value = '') {
  const selected = text.slice(from, to)
  function replace(insert: string, offset = 0, length = insert.length - offset) {
    const start = from + offset
    return { from, to, insert, start, end: start + length }
  }

  if (action === 'link') {
    const link = '[' + (selected || '链接文字') + ']('
    return replace(link + 'https://)', link.length, 8)
  }
  if (action === 'image') {
    const caption = selected || '图片说明'
    return replace('![' + caption + '](' + value + ')', 2, caption.length)
  }
  if (action === 'table' || action === 'divider') {
    if (action === 'divider') from = to
    // 分隔线前留一行，避免上一段被解析为标题。
    const before = from === 0 || text.slice(from - 2, from) === '\n\n' ? '' : text[from - 1] === '\n' ? '\n' : '\n\n'
    const after = text.startsWith('\n\n', to) ? '' : text[to] === '\n' ? '\n' : '\n\n'
    const block = action === 'table' ? value : '---'
    const insert = before + block + after
    if (action === 'table' && block.startsWith('| 列 1 |')) return replace(insert, before.length + 2, 3)
    return replace(insert, before.length + block.length + 2, 0)
  }
  if (action === 'fence') {
    const code = selected || '代码'
    const marker = code.includes('~~~') ? '```' : '~~~'
    const start = (from && text[from - 1] !== '\n' ? '\n' : '') + marker + (value === 'text' ? '' : value) + '\n'
    const end = (code.endsWith('\n') ? '' : '\n') + marker + (to < text.length && text[to] !== '\n' ? '\n' : '')
    return replace(start + code + end, start.length, code.length)
  }
  if (action === 'bold' || action === 'italic' || action === 'strike' || action === 'inline') {
    const mark = marks[action]
    const before = text.slice(0, from)
    const boldOnly = action === 'italic' && before.endsWith('**') && !before.endsWith('***')
    if (!boldOnly && before.endsWith(mark) && text.startsWith(mark, to)) {
      from -= mark.length
      to += mark.length
      return replace(selected)
    }
    const content = selected || (action === 'inline' ? '代码' : '文字')
    return replace(mark + content + mark, mark.length, content.length)
  }

  if (action === 'indent' && !selected) return replace('\t', 1)
  if (action === 'outdent' && !selected && text[from - 1] === '\t') {
    from--
    return replace('')
  }

  // 按行操作时，选区末尾的换行不算下一行。
  const cursor = from
  from = text.slice(0, from).lastIndexOf('\n') + 1
  if (selected.endsWith('\n')) to--
  const next = text.indexOf('\n', to)
  to = next === -1 ? text.length : next
  const lines = text.slice(from, to).split('\n')
  if (action === 'indent' || action === 'outdent') {
    const shifted = lines.map(line => action === 'indent' ? '\t' + line : line.replace(/^(?:\t| {1,4})/, ''))
    const insert = shifted.join('\n')
    // 保留选中的正文。减少缩进时，落在空白中的端点最多退到所在行开头。
    const start = Math.max(from, cursor + shifted[0]!.length - lines[0]!.length)
    const lastLine = from + insert.lastIndexOf('\n') + 1
    const end = Math.max(lastLine, cursor + selected.length + insert.length - (to - from))
    return { from, to, insert, start, end }
  }
  let formatted: string[]
  if (action === 'list' || action === 'ordered' || action === 'task' || action === 'done') {
    formatted = formatList(lines, action)
  } else if (action === 'quote') {
    const remove = lines.every(line => line.startsWith('> '))
    formatted = lines.map(line => remove ? line.slice(2) : '> ' + line)
  } else {
    const prefix = headings[action]
    const remove = lines.every(line => line.startsWith(prefix))
    formatted = lines.map(line => (remove ? '' : prefix) + line.replace(/^#{1,6} +/, ''))
  }
  const result = formatted.join('\n')
  if (selected) return replace(result)
  return replace(result, Math.max(0, cursor + result.length - to), 0)
}
