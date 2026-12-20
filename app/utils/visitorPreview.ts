import type { ComputedRef, InjectionKey } from 'vue'
import type { Article, ArticleDetail, ArticleLink } from './notebook'
import type { Profile, Project } from './portfolio'

export type VisitorDraft =
  | { profile: Profile, project?: never, article?: never }
  | { project: Project, profile?: never, article?: never }
  | { article: Article, profile?: never, project?: never }
export type PreviewPage = 'home' | 'about' | 'resume' | 'project' | 'article'
export const previewProfile: InjectionKey<ComputedRef<Profile | undefined>> = Symbol('previewProfile')
export const previewResume: InjectionKey<() => void> = Symbol('previewResume')

// 记录按发布时间升序排列。更新文章会保留原日期，排到同日文章的最后。
export function previewArticle(post: Article, records: ArticleLink[], leadId?: string): ArticleDetail {
  const others = records.filter(item => item.id !== post.id)
  return {
    ...post,
    previous: others.findLast(item => item.date <= post.date) ?? null,
    next: others.find(item => item.date > post.date) ?? null,
    projectLead: leadId === post.id ? post : others.find(item => item.id === leadId) ?? null,
  }
}
