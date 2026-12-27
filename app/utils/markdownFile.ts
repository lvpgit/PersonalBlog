import type { Article } from './notebook'

export type MarkdownNote = Pick<Article, 'title' | 'summary' | 'tags' | 'body'>

export function noteTags(text: string) {
  return [...new Set(text.split(/[,，]/).map(tag => tag.trim()).filter(Boolean))]
}

async function metadata(source: string) {
  const { parse } = await import('yaml')
  let data: Record<string, unknown>
  try {
    // 日期、数字和布尔字样在笔记里也可以是标题或标签。
    data = parse(source, { schema: 'failsafe', maxAliasCount: 0, prettyErrors: false, logLevel: 'error' })
  } catch {
    throw new Error('无法读取 YAML 头部，请检查缩进、引号和列表格式。')
  }
  const title = data.title ?? ''
  const summary = data.summary ?? data.description ?? ''
  const tags = data.tags ?? []
  if (typeof title !== 'string' || typeof summary !== 'string') throw new Error('标题和摘要应为文本。')
  if (typeof tags !== 'string' && !(Array.isArray(tags) && tags.every(item => typeof item === 'string'))) {
    throw new Error('标签应为文本列表，或用逗号分隔。')
  }
  return {
    title: title.replace(/[\r\n]+/g, ' ').trim(),
    summary: summary.trim(),
    tags: noteTags(typeof tags === 'string' ? tags : tags.join(',')),
  }
}

export async function readMarkdownFile(file: File): Promise<MarkdownNote> {
  if (!/\.(md|markdown)$/i.test(file.name)) throw new Error('请选择 .md 或 .markdown 文件。')
  if (file.size > 4 * 1024 * 1024) throw new Error('文件超过 4 MB，请拆分后再导入。')
  const bytes = await file.arrayBuffer()
  let body
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n?/g, '\n')
  } catch {
    throw new Error('无法读取文字，请将文件另存为 UTF-8 编码。')
  }
  if (body.includes('\0')) throw new Error('请使用 UTF-8 编码的 Markdown 文本文件。')
  if (!body.trim()) throw new Error('这个文件是空的，请换一篇笔记。')

  let fields: Omit<MarkdownNote, 'body'> = { title: '', summary: '', tags: [] }
  // 普通 Markdown 也可以用 --- 作为分隔线，只有开头带键值对时才解析头部。
  if (/^---[ \t]*\n(?:[ \t]*(?:#.*)?\n)*[ \t]*[\w-]+:[ \t\n]/.test(body)) {
    const header = /^---[ \t]*\n([\s\S]*?\n)---[ \t]*(?:\n|$)/.exec(body)
    if (!header) throw new Error('YAML 头部缺少结束行，请用单独一行 --- 结尾。')
    fields = await metadata(header[1]!)
    body = body.slice(header[0].length).replace(/^\n/, '')
  }
  const { summary, tags } = fields
  let title = fields.title
  if (!title) {
    const heading = /^(?:[ \t]*\n)* {0,3}#[ \t]+([^\n]*)(?:\n|$)/.exec(body)
    if (heading) {
      title = heading[1]!.trim().replace(/[ \t]#+$/, '').trimEnd()
      body = body.slice(heading[0].length).replace(/^\n/, '')
    }
    title ||= file.name.replace(/\.[^.]+$/, '').trim()
  }
  if (body.length > 1_000_000) throw new Error('正文超过 100 万字符，请拆分后再导入。')
  if (summary.length > 220) throw new Error('摘要超过 220 个字符，请缩短后再导入。')
  if (tags.length > 32 || tags.some(tag => tag.length > 64)) throw new Error('最多 32 个标签，每个标签最多 64 个字符。')
  return { title, summary, tags, body }
}

export function markdownSource(note: MarkdownNote) {
  const lines = ['---', 'title: ' + JSON.stringify(note.title || '未命名')]
  if (note.summary) lines.push('summary: ' + JSON.stringify(note.summary))
  if (note.tags.length) lines.push('tags: ' + JSON.stringify(note.tags))
  return [...lines, '---', '', note.body].join('\n')
}

export function markdownFilename(title: string) {
  const name = Array.from(title.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-').trim()).slice(0, 60).join('').replace(/[. ]+$/, '') || '未命名'
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)
  return (reserved ? '_' : '') + name + '.md'
}

function download(name: string, file: Blob) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function downloadMarkdown(note: MarkdownNote) {
  download(markdownFilename(note.title), new Blob([markdownSource(note)], { type: 'text/markdown;charset=utf-8' }))
}

export interface MarkdownSelection {
  notes: { note: MarkdownNote, label: string }[]
  batch?: boolean
}

export async function downloadArchive(
  { notes, batch }: MarkdownSelection, images: string[], signal: AbortSignal,
  onImage: (name: string, done: number) => void,
) {
  const { strToU8, Zip, ZipPassThrough } = await import('fflate')
  // 原图已压缩。逐张写入 ZIP，避免把所有原图和完整压缩包同时放在 JS 堆里。
  const parts: Blob[] = []
  const archive = new Zip((error, chunk) => {
    if (error) throw error
    parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]))
  })
  function add(name: string, bytes: Uint8Array) {
    const file = new ZipPassThrough(name)
    archive.add(file)
    file.push(bytes, true)
  }
  notes.forEach(({ note, label }, index) => {
    const prefix = batch ? `${String(index + 1).padStart(2, '0')}-${label}-` : ''
    add(prefix + markdownFilename(note.title), strToU8(markdownSource(note)))
  })
  for (const [index, name] of images.entries()) {
    onImage(name, index)
    const response = await fetch('/api/media/' + name, { signal, redirect: 'error', cache: 'no-store' })
    if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/')) throw new Error('image')
    add('images/' + name, new Uint8Array(await response.arrayBuffer()))
  }
  signal.throwIfAborted()
  archive.end()
  const name = batch ? '文章导出.zip' : markdownFilename(notes[0]!.note.title).replace(/\.md$/, '.zip')
  download(name, new Blob(parts, { type: 'application/zip' }))
}
