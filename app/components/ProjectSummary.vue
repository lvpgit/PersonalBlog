<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import type { Project } from '~/utils/portfolio'

defineProps<{ project: Project }>()
</script>

<template>
  <NuxtLink class="project-row" :to="'/projects/' + project.id">
    <ProjectArt :project="project.id" :cover="project.cover" />
    <h3>{{ project.name }}<small v-if="project.title">{{ project.title }}</small></h3>
    <ArrowUpRight :size="18" />
    <p v-if="project.summary">{{ project.summary }}</p>
    <ProjectMeta :project="project" />
  </NuxtLink>
</template>

<style scoped>
.project-row { display: grid; align-items: center; grid-template-columns: 54px minmax(0, 1fr) auto; gap: 10px 14px; }
.project-row + .project-row { border-top: 1px solid var(--hairline); padding-top: 21px; margin-top: 21px; }
.project-row .artwork { width: 100%; aspect-ratio: 1.25; }
h3 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 12px; font-size: 23px; letter-spacing: -.025em; }
small { font: 400 15px/1.6 var(--sans); color: var(--muted); letter-spacing: 0; }
p, .project-meta { grid-column: 1 / -1; }
p { color: var(--secondary); font-size: 15px; line-height: 1.85; text-wrap: pretty; }
.project-row > svg { color: var(--muted); transition: transform .22s var(--ease); }
.project-row:is(:hover, :focus-visible) > svg { transform: translate(3px, -3px); color: var(--accent); }
@media (max-width: 960px) {
  .project-row { grid-template-columns: 44px minmax(0, 1fr) auto; gap: 9px 10px; }
  h3 { font-size: 20px; gap: 2px 9px; }
  small { font-size: 14px; }
  p { font-size: 14.5px; }
}
</style>
