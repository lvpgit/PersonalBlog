<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import orbit from '~/assets/project-orbit.webp'
import type { Project } from '~/utils/portfolio'

defineProps<{ project: Project, spotlight?: boolean }>()
</script>

<template>
  <NuxtLink class="project-row" :class="{ spotlight }" :to="'/projects/' + project.id">
    <div v-if="spotlight" class="cover">
      <img :src="project.cover || orbit" :class="{ custom: project.cover }" width="410" height="220" alt="">
    </div>
    <ProjectArt v-else :project="project.id" :cover="project.cover" />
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

.spotlight { grid-template-columns: minmax(0, 1fr) auto; padding: 22px 0 26px; gap: 9px 14px; }
.cover {
  grid-column: 1 / -1; aspect-ratio: 410 / 224; width: 100%; max-height: 284px; overflow: hidden;
  margin-bottom: 9px; border-radius: 10px; background: linear-gradient(120deg, #edf3ff, #e1ebff 60%, #f1f6ff);
}
.cover img { width: 100%; height: 100%; object-fit: contain; transition: transform .52s var(--ease); }
.cover .custom { object-fit: cover; }
.spotlight h3 { font: 500 30px/1.4 Georgia, var(--serif); gap: 3px 14px; }
.spotlight small { font-size: 14px; }
.spotlight p {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden;
  color: var(--muted); font-size: 14px;
}
.spotlight .project-meta { margin-top: 4px; }
@media (hover: hover) {
  .spotlight:hover img { transform: scale(1.04); }
}
@media (max-width: 760px) {
  .spotlight { padding-block: 17px 22px; }
  .cover { max-height: 225px; }
  .spotlight h3 { font-size: 26px; }
  .spotlight p { font-size: 13px; }
}
</style>
