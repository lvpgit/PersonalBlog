<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'

useHead({ title: '项目' })
const { posts } = useNotebook()
const { projects, featured } = usePortfolio()
const ordered = computed(() => [...projects.value].sort((a, b) =>
  Number(b.id === featured.value?.id) - Number(a.id === featured.value?.id)))
</script>

<template>
  <div class="inner">
    <PageHeading title="项目" description="做过的项目，以及从第一行代码开始的开发记录。" />
    <NuxtLink v-for="p in ordered" :key="p.id" class="work" :to="'/projects/' + p.id">
      <ProjectArt :project="p.id" />
      <div>
        <div class="meta"><strong v-if="p.id === featured?.id">代表项目</strong>{{ p.status }} <span>·</span> {{ posts.filter(post => post.project === p.id).length }} 篇记录</div>
        <h2>{{ p.name }} <span v-if="p.title">{{ p.title }}</span></h2>
        <p v-if="p.summary">{{ p.summary }}</p>
      </div>
      <ArrowUpRight class="arrow" :stroke-width="1.6" />
    </NuxtLink>
  </div>
</template>

<style scoped>
.work { display: grid; grid-template-columns: 24% 1fr auto; align-items: center; gap: 4.2%; border-top: 1px solid var(--line); padding: clamp(24px, 3vw, 40px) 0; }
.work:last-child { border-bottom: 1px solid var(--line); }
.meta { font-size: 13px; color: var(--muted); display: flex; flex-wrap: wrap; }
.meta strong { color: var(--accent); font-weight: 500; margin-right: 13px; }
.work > div { min-width: 0; }
.meta span { margin: 0 4px; }
h2 { display: flex; align-items: center; flex-wrap: wrap; gap: 0 22px; margin: 6px 0 10px;
  font: 600 clamp(34px, 3.4vw, 46px)/1.25 var(--latin); letter-spacing: -.045em; }
h2 span { font: 500 clamp(17px, 1.6vw, 22px)/1.5 var(--sans); letter-spacing: .02em; }
p { color: var(--secondary); font-size: 15px; line-height: 1.85; }
.arrow { transition: transform .25s var(--ease); }
.work:hover .arrow { transform: translate(4px, -4px); }
@media (max-width: 700px) {
  .work { display: block; padding: 26px 0; }
  .work::after { content: ''; display: block; clear: both; }
  .artwork { float: right; width: 30%; aspect-ratio: 1.2; max-width: 122px; margin: 0 0 15px 14px; }
  .arrow { display: none; }
  h2 { flex-direction: column; align-items: flex-start; }
  p { font-size: 14px; margin-top: 15px; clear: both; }
}
</style>
