import type { InjectionKey, WritableComputedRef } from 'vue'

export const themes = [
  { id: 'cool', name: '冷白', paper: '#f8fbfe' },
  { id: 'warm', name: '暖白', paper: '#fbf6ea' },
  { id: 'sage', name: '护眼', paper: '#e8efe3' },
  { id: 'night', name: '深色', paper: '#152332' },
] as const

export type Theme = typeof themes[number]
export const themeKey: InjectionKey<WritableComputedRef<Theme>> = Symbol('theme')
