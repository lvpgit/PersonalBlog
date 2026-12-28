<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'

const description = '做过的项目，以及从第一行代码开始的开发记录。'
usePublicHead(() => ({ path: '/projects', title: '项目', description }))
const { data: counts, error } = await useFetch<Record<string, number>>(usePublicApi('feed/projects'), {
  key: 'public:project-counts',
})
if (error.value) throw error.value
const { projects, featured } = usePortfolio()
</script>

<template>
  <div class="inner">
    <PageHeading title="项目" :description="projects.length ? description : ''" />
    <NuxtLink v-for="p in projects" :key="p.id" class="work" :to="'/projects/' + p.id">
      <img v-if="p.cover" v-bind="responsiveImage(p.cover, '(max-width: 700px) 122px, min(17vw, 245px)')" loading="lazy" alt="">
      <div>
        <div class="meta">
          <strong v-if="p.id === featured?.id">代表项目</strong>{{ p.status }}
          <template v-if="counts?.[p.id]"><span>·</span> {{ counts[p.id] }} 篇记录</template>
        </div>
        <h2>{{ p.name }} <span v-if="p.title">{{ p.title }}</span></h2>
        <p v-if="p.summary">{{ p.summary }}</p>
        <ProjectMeta :project="p" />
      </div>
      <ArrowUpRight class="arrow" :stroke-width="1.6" />
    </NuxtLink>
    <EmptyCollection v-if="!projects.length">暂时没有公开的项目。</EmptyCollection>
  </div>
</template>

<style scoped>
.work { display: flex; align-items: center; gap: 4.2%; border-top: 1px solid var(--line); padding: 29px 0; }
.work:last-child { border-bottom: 1px solid var(--line); }
.meta { font-size: 13px; color: var(--muted); display: flex; flex-wrap: wrap; }
.meta strong { color: var(--accent); font-weight: 500; margin-right: 13px; }
.work > div { flex: 1; min-width: 0; }
img { width: 18%; aspect-ratio: 1.6; object-fit: cover; border-radius: 6px; }
.meta span { margin: 0 4px; }
h2 { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 15px; margin: 6px 0 10px;
  font-size: 25px; letter-spacing: -.02em; }
h2 span { font: 400 16px/1.6 var(--sans); letter-spacing: 0; color: var(--muted); }
.project-meta { margin-top: 9px; }
p { color: var(--secondary); font-size: 15px; line-height: 1.85; }
.arrow { color: var(--muted); width: 18px; transition: transform .25s var(--ease); }
.work:hover .arrow { transform: translate(4px, -4px); }
@media (min-width: 1001px) {
  .work > div:has(p) { display: grid; grid-template-columns: 40% minmax(0, 1fr); column-gap: 7%; }
  .work p { grid-column: 2; grid-row: 1 / 4; align-self: center; font: 500 16px/1.9 var(--serif); text-wrap: pretty; }
  .project-meta { margin-top: 0; }
}
@media (max-width: 700px) {
  .work { display: block; padding: 26px 0; }
  .work::after { content: ''; display: block; clear: both; }
  img { float: right; width: 30%; aspect-ratio: 1.2; max-width: 122px; margin: 0 0 15px 14px; }
  .arrow { display: none; }
  h2 { flex-direction: column; align-items: flex-start; font-size: 22px; }
  h2 span { font-size: 15px; }
  p { font-size: 14px; margin-top: 15px; clear: both; }
}
</style>
