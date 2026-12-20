import { structuredPatch } from 'diff'
import type { Article } from './notebook'

export function changedFields(before: Article, after: Article, oldProject: string, newProject: string,
                              oldSeries?: string | null, newSeries?: string | null) {
  return [
    { label: '标题', before: before.title, after: after.title },
    { label: '摘要', before: before.summary, after: after.summary },
    { label: '所属项目', before: oldProject, after: newProject },
    { label: '所属专栏', before: oldSeries ?? '', after: newSeries ?? '' },
    { label: '标签', before: before.tags.join('、'), after: after.tags.join('、') },
  ].filter(field => field.before !== field.after)
}

// 补齐行尾，让 Markdown 最后一行的换行变化显示为空行差异。
export function bodyChanges(before: string, after: string) {
  const patch = structuredPatch('', '', before && before + '\n', after && after + '\n', '', '', {
    context: 2, stripTrailingCr: true, maxEditLength: 1200, timeout: 200,
  })
  if (!patch) return null
  let added = 0
  let removed = 0
  const blocks = patch.hunks.map(hunk => {
    let oldLine = hunk.oldStart
    let newLine = hunk.newStart
    return hunk.lines.map(line => {
      const mark = line[0]
      if (mark === '+') added++
      if (mark === '-') removed++
      return {
        mark, text: line.slice(1),
        before: mark === '+' ? null : oldLine++,
        after: mark === '-' ? null : newLine++,
      }
    })
  })
  return { blocks, added, removed }
}
