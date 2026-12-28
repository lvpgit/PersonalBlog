<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import type { Project } from '~/utils/portfolio'

defineProps<{ project: Project, compact?: boolean }>()
</script>

<template>
  <NuxtLink class="project-row" :class="{ compact }" :to="'/projects/' + project.id">
    <img v-if="project.cover" class="thumb" :src="thumbnailUrl(project.cover)" loading="lazy" alt="">
    <h3>{{ project.name }}<small v-if="project.title">{{ project.title }}</small></h3>
    <ArrowUpRight :size="16" />
    <template v-if="!compact">
      <p v-if="project.summary">{{ project.summary }}</p>
      <ProjectMeta :project="project" />
    </template>
  </NuxtLink>
</template>

<style scoped>
.project-row { overflow-wrap: anywhere; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 20px; align-content: start; padding: 22px 0; }
.project-row:has(.thumb) { grid-template-columns: var(--thumb, 36px) minmax(0, 1fr) auto; }
.thumb { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 4px; margin-top: 4px; }
h3 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 13px; font: 500 25px/1.35 Georgia, var(--serif); letter-spacing: -.015em; }
small { font: 400 14px/1.5 var(--sans); color: var(--secondary); letter-spacing: 0; }
p, .project-meta { grid-column: -3 / -1; }
p { color: var(--secondary); font-size: 14px; line-height: 1.9; text-wrap: pretty; }
.project-row > svg { color: var(--muted); margin-top: 9px; transition: transform .22s var(--ease); }
.project-row:is(:hover, :focus-visible) > svg { transform: translate(3px, -3px); color: var(--accent); }
.compact { min-height: 80px; --thumb: 43px; column-gap: 18px; align-content: center; align-items: center; padding-block: 12px; }
.compact + .compact { border-top: 1px solid var(--line); }
.compact > svg, .compact .thumb { margin: 0; }
.compact h3 { flex-direction: column; font-size: 24px; line-height: 1.15; gap: 5px; }
.compact small { font-size: 13px; color: var(--muted); }
@media (max-width: 960px) {
  .project-row { column-gap: 13px; }
  h3 { gap: 3px 9px; }
  small { font-size: 13px; }
}
@media (max-width: 760px) {
  .project-row { --thumb: 30px; padding: 17px 0; }
  .compact { min-height: 0; padding: 19px 0; }
  h3, .compact h3 { font-size: 22px; flex-direction: row; gap: 4px 11px; }
  small, .compact small { font-size: 12.5px; }
  p { font-size: 13.5px; }
}
</style>
