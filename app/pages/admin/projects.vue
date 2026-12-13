<script setup lang="ts">
import { ArrowUpRight, PenLine, Plus, SquarePen, Star } from '@lucide/vue'
import type { Project } from '~/utils/portfolio'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '项目管理' })
const { projects, featured, savePortfolio, saving } = usePortfolio()
const { posts } = useNotebook()
const editing = ref<Project>()
const opened = ref(false)
const message = ref('')
const error = ref('')

function open(project?: Project) {
  editing.value = project
  message.value = error.value = ''
  opened.value = true
}

async function promote(project: Project) {
  message.value = ''
  error.value = await savePortfolio({ type: 'project', project, featured: true })
  if (!error.value) message.value = project.name + ' 已设为首页和「关于我」的代表项目。'
}
</script>

<template>
  <div class="inner manage">
    <div class="management-heading">
      <h1 class="heading">项目管理</h1>
      <button class="primary" @click="open()"><Plus :size="18" />新建项目</button>
    </div>
    <p class="hint">每个项目都有独立展示页，可以关联多篇文章。保存后，读者即可看到项目介绍。</p>
    <p v-if="message" class="message" role="status">{{ message }}</p>
    <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    <div class="list">
      <article v-for="project in projects" :key="project.id">
        <ProjectArt :project="project.id" />
        <div class="details">
          <h2>
            <NuxtLink :to="'/projects/' + project.id">{{ project.name }} <ArrowUpRight :size="15" /></NuxtLink>
            <span v-if="project.id === featured?.id"><Star :size="13" fill="currentColor" />代表项目</span>
          </h2>
          <p>{{ [project.title, project.status, posts.filter(p => p.project === project.id).length + ' 篇记录'].filter(Boolean).join(' · ') }}</p>
        </div>
        <div class="actions">
          <button v-if="project.id !== featured?.id" :disabled="saving" @click="promote(project)"><Star :size="15" />设为代表项目</button>
          <button @click="open(project)"><PenLine :size="15" />编辑</button>
          <NuxtLink :to="{ path: '/admin/write/new', query: { project: project.id } }"><SquarePen :size="15" />写记录</NuxtLink>
        </div>
      </article>
    </div>
    <ProjectDialog v-if="opened" :project="editing" @close="opened = false"
      @saved="message = $event.name + (editing ? ' 已更新。' : ' 已创建，可以开始写记录了。')" />
  </div>
</template>

<style scoped>
.manage { padding-top: clamp(35px, 4vw, 60px); }
.management-heading, .actions, .actions > *, h2, h2 span { display: flex; align-items: center; }
.management-heading { justify-content: space-between; gap: 10px; }
.heading { font-size: clamp(30px, 3.2vw, 48px); }
.hint, .details p, .message { color: var(--muted); font-size: 14px; margin-top: 10px; }
.message { color: #156357; }
.list { margin-top: 32px; border-top: 1px solid var(--line); }
article { display: grid; align-items: center; grid-template-columns: 108px minmax(0, 1fr) auto; gap: 24px; padding-block: 22px; border-bottom: 1px solid var(--line); }
h2 { gap: 5px 15px; flex-wrap: wrap; font-size: 21px; font-weight: 550; }
h2 a { overflow-wrap: anywhere; }
h2 a svg { display: inline; color: var(--muted); }
h2 span { gap: 5px; color: var(--accent); font-size: 13px; font-weight: 500; }
.details p { margin-top: 5px; }
.actions { justify-content: flex-end; gap: 22px; flex-wrap: wrap; }
.actions > * { gap: 5px; min-height: 40px; color: var(--secondary); font-size: 14px; }
.actions > *:last-child, .actions > *:hover { color: var(--accent); }
@media (max-width: 800px) {
  article { grid-template-columns: minmax(0, 1fr); gap: 10px; padding-block: 18px 10px; }
  .artwork { display: none; }
  .actions { justify-content: flex-start; gap: 2px 17px; }
  .hint, .details p, .actions > * { font-size: 13px; }
}
@media (max-width: 450px) {
  .primary { padding-inline: 12px; }
  .actions { gap: 0 14px; }
  .actions svg { width: 13px; }
}
</style>
