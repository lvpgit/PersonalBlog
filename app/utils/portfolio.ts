export const projectStatuses = ['开发中', '迭代中', '已完成', '已归档'] as const

export interface Project {
  id: string
  name: string
  title: string
  status: typeof projectStatuses[number]
  stack: string[]
  summary: string
  note: string
  repo?: string
  demo?: string
}

export interface Profile {
  name: string
  role: string
  intro: string
  skills: string[]
  bio: string
  email: string
  github: string
  website: string
}

export interface Portfolio {
  revision: number
  profile: Profile | null
  projects: Project[]
  featuredId: string | null
}

export type PortfolioChange =
  | { type: 'profile', profile: Profile }
  | { type: 'project', project: Project, featured: boolean }

export const sampleProfile: Profile = {
  name: '林舟',
  role: '后端开发工程师',
  intro: '写搜索引擎，也记录数据库调优的过程。',
  skills: ['Java', 'Spring Boot', 'MySQL'],
  bio: '我喜欢从一个具体的问题开始写代码。为了在笔记里搜到中文短语，我做了一个小型搜索引擎，从分词、倒排索引到相关性排序，一步步验证每个选择。\n\n这里也记录一些工程实践，像是怎么读懂一份慢查询日志，以及如何让一次性能优化可以复现。',
  email: 'hello@example.com',
  github: '',
  website: '',
}

export function splitSkills(value: string) {
  return [...new Set(value.split(/[,，、]/).map(item => item.trim()).filter(Boolean))]
}
