<script setup lang="ts">
import { X } from '@lucide/vue'

useHead({ title: '文章' })
const route = useRoute()
const { posts } = useNotebook()
const filters = [
  { name: '全部', key: '' },
  { name: '技术笔记', key: 'notes' },
  { name: '项目记录', key: 'projects' },
]
const selected = computed(() => filters.find(item => item.key === route.query.type)?.key || '')
const tag = computed(() => typeof route.query.tag === 'string' ? route.query.tag : '')
const displayed = computed(() => posts.value.filter(post => {
  if (tag.value) return post.tags.includes(tag.value)
  if (selected.value === 'projects') return !!post.project
  if (selected.value === 'notes') return !post.project
  return true
}))
</script>

<template>
  <div class="inner">
    <PageHeading title="文章" />
    <div class="tools">
      <div v-if="tag" class="filter">
        <NuxtLink class="secondary" to="/articles">#{{ tag }} <X :size="16" aria-label="清除标签" /></NuxtLink>
      </div>
      <nav v-else class="tabs" aria-label="按类型筛选">
        <NuxtLink v-for="filter in filters" :key="filter.key"
          :to="{ path: '/articles', query: filter.key ? { type: filter.key } : {} }"
          :aria-current="selected === filter.key ? 'true' : 'false'">
          {{ filter.name }}
        </NuxtLink>
      </nav>
      <span class="count">{{ displayed.length }} 篇</span>
    </div>
    <PostList v-if="displayed.length" :articles="displayed" />
    <div v-else class="empty"><p>这个分类还没有文章。</p><NuxtLink class="text-link" to="/articles">查看全部文章</NuxtLink></div>
  </div>
</template>

<style scoped>
.tools { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.count { font-size: 14px; color: var(--muted); white-space: nowrap; }
.filter { min-width: 0; padding-bottom: 16px; overflow-wrap: anywhere; }
@media (max-width: 365px) { .tabs { gap: 13px; } .tabs a { font-size: 14px; } .count { font-size: 12px; } }
</style>
