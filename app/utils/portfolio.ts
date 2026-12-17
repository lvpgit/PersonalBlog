export const projectStatuses = ['开发中', '迭代中', '已完成', '已归档'] as const

export interface ProjectMetric {
  label: string
  value: string
  context: string
}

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
  period: string
  role: string
  cover: string
  diagram: string
  architecture: string
  challenge: string
  outcome: string
  leadArticleId?: string
  metrics?: ProjectMetric[]
  snippet: string
  searchDemo: boolean
  hidden: boolean
}

export const experienceTypes = [
  { type: 'EDUCATION', label: '教育背景', name: '教育经历' },
  { type: 'INTERNSHIP', label: '实习经历', name: '实习经历' },
  { type: 'WORK', label: '工作经历', name: '正式工作' },
] as const

export type ExperienceType = typeof experienceTypes[number]['type']

export interface Experience {
  type: ExperienceType | 'UNCLASSIFIED'
  period: string
  title: string
  organization: string
  description: string
  degree?: string | null
  department?: string | null
}

export function groupExperiences(items: Experience[]) {
  return [...experienceTypes, { type: 'UNCLASSIFIED', label: '过往经历', name: '待分类经历' } as const]
    .map(group => ({ ...group, items: items.filter(item => item.type === group.type) }))
    .filter(group => group.items.length)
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
  avatar: string
  resume: string
  experiences: Experience[]
}

export function hasWebResume(profile: Profile) {
  return Boolean(profile.bio || profile.skills.length || profile.experiences.length)
}

export function hasProfileIntro(profile: Profile | null) {
  return Boolean(profile && (profile.intro || profile.avatar || hasWebResume(profile)))
}

export function hasProfileActions(profile: Profile) {
  return Boolean(profile.resume || hasWebResume(profile) || profile.email || profile.github || profile.website)
}

export interface Site {
  name: string
  headline: string
  description: string
  logo: string
}

export interface Portfolio {
  site: Site
  revision: number
  profile: Profile | null
  sampleProfile?: Profile
  projects: Project[]
  featuredId: string | null
}

export type PortfolioChange =
  | { type: 'site', site: Site, featuredId: string | null }
  | { type: 'profile', profile: Profile }
  | { type: 'project', project: Project, featured: boolean, publishedCount?: number }
  | { type: 'order', ids: string[] }
  | { type: 'delete', id: string }

export function splitSkills(value: string) {
  return [...new Set(value.split(/[,，、]/).map(item => item.trim()).filter(Boolean))]
}
