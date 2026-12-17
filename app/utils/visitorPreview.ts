import type { ComputedRef, InjectionKey } from 'vue'
import type { Profile, Project } from './portfolio'

export type VisitorDraft = { profile: Profile, project?: never } | { project: Project, profile?: never }
export type PreviewPage = 'home' | 'about' | 'resume' | 'project'
export const previewProfile: InjectionKey<ComputedRef<Profile | undefined>> = Symbol('previewProfile')
export const previewResume: InjectionKey<() => void> = Symbol('previewResume')
