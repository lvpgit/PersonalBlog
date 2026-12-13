<script setup lang="ts">
import { ArrowLeft, ArrowUpRight } from '@lucide/vue'

const route = useRoute()
const { projectById } = usePortfolio()
const project = computed(() => projectById(String(route.params.id)))
const { posts } = useNotebook()
if (!project.value && import.meta.server) setResponseStatus(404)
const records = computed(() => posts.value.filter(post => post.project === route.params.id).reverse())
useHead(() => ({ title: project.value?.name || '项目' }))
</script>

<template>
  <div v-if="project" class="inner">
    <NuxtLink to="/projects" class="back"><ArrowLeft :size="17" /> 全部项目</NuxtLink>
    <header>
      <div>
        <div class="meta">{{ project.status }} <span>{{ project.stack.join(' / ') }}</span></div>
        <h1>{{ project.name }}</h1>
        <h2 v-if="project.title">{{ project.title }}</h2>
        <p v-if="project.summary">{{ project.summary }}</p>
        <p v-if="project.note">{{ project.note }}</p>
        <div v-if="project.repo || project.demo" class="links">
          <a v-if="project.repo" class="text-link" :href="project.repo" target="_blank" rel="noopener noreferrer">查看源码 <ArrowUpRight :size="16" /></a>
          <a v-if="project.demo" class="text-link" :href="project.demo" target="_blank" rel="noopener noreferrer">在线演示 <ArrowUpRight :size="16" /></a>
        </div>
      </div>
      <ProjectArt :project="project.id" />
    </header>
    <section>
      <h2>开发记录</h2>
      <span v-if="records.length">按开发顺序</span>
    </section>
    <PostList v-if="records.length" :articles="records" />
    <p v-else class="no-records">这个项目还没有发布开发记录。</p>
  </div>
  <MissingItem v-else />
</template>

<style scoped>
header { display: grid; grid-template-columns: minmax(0, 1.55fr) 1fr; gap: 6%; align-items: center; overflow-wrap: anywhere; }
.links { display: flex; flex-wrap: wrap; gap: 24px; margin-top: 20px; }
.no-records { border-top: 1px solid var(--line); padding-top: 24px; }
header p { white-space: pre-line; }
.meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 16px; color: var(--accent); font-size: 14px; }
.meta span { color: var(--muted); font: 14px var(--mono); }
h1 { font: 600 clamp(54px, 6vw, 88px)/1.12 var(--latin); letter-spacing: -.05em; margin: 12px 0; }
h2 { font-size: clamp(20px, 1.8vw, 26px); font-weight: 600; }
p { font-size: 16px; line-height: 1.95; color: var(--secondary); margin-top: 12px; }
section { display: flex; justify-content: space-between; align-items: baseline; margin: clamp(40px, 6vw, 80px) 0 20px; }
section span { color: var(--muted); font-size: 13px; }
@media (max-width: 760px) {
  header { display: block; }
  .artwork { display: none; }
  p { font-size: 15px; }
}
</style>
