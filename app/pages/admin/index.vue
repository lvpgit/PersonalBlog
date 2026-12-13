<script setup lang="ts">
import { ArrowUpRight, PenLine, Plus, Search } from '@lucide/vue'
import type { ArticleSummary, Entry } from '~/utils/notebook'

const { projectById } = usePortfolio()
definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '文章管理' })
const entries = await $fetch<Record<string, Entry<ArticleSummary>>>('/api/admin/articles')
const tabs = ['全部', '草稿', '已发布'] as const
const tab = ref<typeof tabs[number]>('全部')
const search = ref('')
const items = computed(() => Object.values(entries)
  .sort((a, b) => b.changedAt - a.changedAt)
  .map(entry => {
    const post = (entry.draft || entry.published) as ArticleSummary
    return { ...entry, post, date: localDate(new Date(entry.changedAt)) }
  }))

const counts = computed(() => [
  items.value.length,
  items.value.filter(item => item.draft).length,
  items.value.filter(item => item.published).length,
])
const shown = computed(() => items.value.filter(item => {
  if (tab.value === '草稿' && !item.draft) return false
  if (tab.value === '已发布' && !item.published) return false
  return [item.post.title, item.published?.title, projectById(item.post.project)?.name].join(' ')
    .toLowerCase().includes(search.value.trim().toLowerCase())
}))
</script>

<template>
  <div class="inner manage">
    <div class="management-heading">
      <h1 class="heading">文章管理</h1>
      <NuxtLink to="/admin/write/new" class="primary"><Plus :size="18" />写文章</NuxtLink>
    </div>
    <p>草稿仅自己可见。修改已发布文章时，读者仍然能看到上一次发布的版本。</p>

    <div class="tools">
      <div class="tabs" role="group" aria-label="筛选文章">
        <button v-for="(name, i) in tabs" :key="name" :aria-pressed="tab === name" @click="tab = name">
          {{ name }} <span>{{ counts[i] }}</span>
        </button>
      </div>
      <label class="lookup"><Search :size="16" /><input v-model="search" aria-label="搜索标题或项目" type="search" placeholder="搜索标题或项目"></label>
    </div>
    <div v-for="item in shown" :key="item.post.id" class="managed-post">
      <div class="post-info">
        <NuxtLink :to="'/admin/write/' + item.post.id">{{ item.post.title }}</NuxtLink>
        <p>{{ item.date.replaceAll('-', '.') }}　{{ projectById(item.post.project)?.name || '技术笔记' }}</p>
      </div>
      <span class="status" :class="{ drafting: item.draft }">
        {{ item.draft ? (item.published ? '有未发布修改' : '草稿') : '已发布' }}
      </span>
      <div class="actions">
        <NuxtLink v-if="item.published" :to="'/articles/' + item.post.id">查看 <ArrowUpRight :size="15" /></NuxtLink>
        <NuxtLink :to="'/admin/write/' + item.post.id"><PenLine :size="15" />编辑</NuxtLink>
      </div>
    </div>
    <div v-if="!shown.length" class="empty">
      <p>{{ search ? '没有匹配的文章。' : '这里还没有' + tab + '文章。' }}</p>
      <button v-if="search" class="text-link" @click="search = ''">清除搜索</button>
      <NuxtLink v-else class="text-link" to="/admin/write/new">写一篇文章</NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.manage { padding-top: clamp(35px, 4vw, 60px); }
.management-heading, .tools { display: flex; align-items: center; justify-content: space-between; gap: 18px; }
.heading { font-size: clamp(30px, 3.2vw, 48px); }
.manage > p { font-size: 14px; margin-top: 10px; color: var(--muted); }
.tools { border-bottom: 1px solid var(--line); margin-top: 34px; }
.tabs span { font: 13px var(--mono); }
.lookup { display: flex; align-items: center; gap: 9px; padding: 7px 12px; background: var(--glass); border-radius: 8px; color: var(--muted); border: 1px solid var(--line); }
.lookup input { border: none; flex: 1; outline: none; background: transparent; color: var(--ink); font-size: 14px; width: 180px; min-width: 0; }
.lookup:focus-within { border-color: var(--accent); }
.managed-post { display: grid; grid-template-columns: 1fr 140px 160px; gap: 18px; align-items: center; padding: 20px 0; border-bottom: 1px solid var(--hairline); }
.post-info { min-width: 0; }
.post-info a { font-size: 17px; font-weight: 550; overflow-wrap: anywhere; }
.post-info p { color: var(--muted); font-size: 13px; margin-top: 3px; }
.status { display: inline-flex; align-items: center; gap: 8px; color: #19665a; font-size: 13px; }
.status::before { display: block; content: ''; width: 6px; height: 6px; border-radius: 50%; background-color: currentColor; }
.status.drafting { color: #8f5518; }
.actions { display: flex; justify-content: flex-end; gap: 24px; }
.actions a { display: inline-flex; align-items: center; min-height: 40px; gap: 5px; font-size: 14px; color: var(--secondary); }
.actions a:hover { color: var(--accent); }
@media (max-width: 700px) {
  .manage > p { font-size: 13px; }
  .tools { align-items: stretch; flex-direction: column-reverse; margin-top: 22px; gap: 8px; }
  .lookup input { font-size: 16px; }
  .primary { padding-inline: 14px; }
  .managed-post { grid-template-columns: 1fr auto; gap: 4px; padding-block: 15px 10px; }
  .post-info { grid-column: 1 / -1; }
  .actions { gap: 16px; }
}
</style>
