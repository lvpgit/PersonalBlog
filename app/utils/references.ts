export interface SiteReference {
  path: string
  label: string
  line: number
  occurrence: number
}

export interface ReferenceSource {
  id: string
  title: string
  project?: string
  seriesId?: string
  links: SiteReference[]
}

export interface ReferenceReport {
  total: number
  sources: ReferenceSource[]
}

export type LinkLookup = (paths: string[]) => Promise<Record<string, string>>

const issues: Record<string, string> = {
  draft: '尚未发布', withdrawn: '文章已撤回', trash: '文章在回收站',
  hidden: '项目已隐藏', empty: '专栏暂无公开文章', missing: '目标不存在',
}

export function linkIssue(path: string, state: string) {
  return state === 'hidden' && path.startsWith('/articles/') ? '所属项目已隐藏' : issues[state]
}

export async function linkStates(links: { path: string }[], lookup: LinkLookup) {
  const paths = [...new Set(links.map(link => link.path))]
  const states: Record<string, string> = {}
  for (let i = 0; i < paths.length; i += 100) {
    Object.assign(states, await lookup(paths.slice(i, i + 100)))
  }
  return states
}

// 只提醒操作后仍然公开的来源。专栏失去最后一篇公开文章时，目录也随之不可见。
export function affectedLinks(sources: ReferenceSource[], target: string, hideProject: boolean) {
  const removed = new Set([target])
  const empty = new Set<string>()
  for (const source of sources) {
    const path = '/articles/' + source.id
    if (path === target || (hideProject && source.project && '/projects/' + source.project === target)) {
      removed.add(path)
      if (source.seriesId) empty.add(source.seriesId)
    }
  }
  const remaining = sources.filter(source => !removed.has('/articles/' + source.id))
  for (const source of remaining) {
    if (source.seriesId) empty.delete(source.seriesId)
  }
  for (const id of empty) removed.add('/series/' + id)
  return referencesTo(remaining, removed)
}

export function referencesTo(sources: ReferenceSource[], paths: Set<string>) {
  return sources.flatMap(source => {
    const links = source.links.filter(link => paths.has(link.path))
    return links.length ? [{ ...source, links }] : []
  })
}
