import type { ArticleSummary } from './notebook'

export function searchWords(query: string) {
  return [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))]
}

// 保留原文大小写。奇数位是命中项，Vue 按纯文本渲染。
export function highlightParts(text: string, words: string[]) {
  if (!words.length) return [text]
  const pattern = [...words].sort((a, b) => b.length - a.length)
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return text.split(new RegExp('(' + pattern + ')', 'iu'))
}

export function matchingWord(text: string, words: string[]) {
  const lower = text.toLowerCase()
  return words.find(word => lower.includes(word))
}

export function excerpt(text: string, words: string[], before = 14) {
  const plain = text.replace(/^[ \t]*(?:`{3,}|~{3,}).*$/gm, '')
    .replace(/^ {0,3}(?:#{1,6}|>)[ \t]+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1').replace(/`|\*\*|~~/g, '')
  const word = matchingWord(plain, words)
  const at = word ? plain.toLowerCase().indexOf(word) : 0
  // 优先从命中行或句首展示，避免把上一段的标题、代码块结尾一起截进来。
  const prefix = plain.slice(0, at).split(/[\n。！？]/).at(-1)!.trimStart()
  const suffix = plain.slice(at).split(/\n\s*\n/, 1)[0]!
  const chars = [...(prefix + suffix).replace(/\s+/g, ' ').trim()]
  const start = Math.max(0, [...prefix.replace(/\s+/g, ' ')].length - before)
  const end = start + before + (word?.length ?? 0) + 72
  return (start ? '…' : '') + chars.slice(start, end).join('') + (end < chars.length ? '…' : '')
}

export function articleResult(post: Pick<ArticleSummary, 'id' | 'snippet'>, words: string[], before = 14) {
  const path = '/articles/' + post.id
  const snippet = post.snippet && words.length ? excerpt(post.snippet, words, before) : ''
  const findText = snippet && matchingWord(snippet, words)
  if (!findText) return { to: path, snippet: '' }
  return { to: { path, state: { findText }, force: true }, snippet }
}
