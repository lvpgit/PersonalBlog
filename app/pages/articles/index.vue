<script setup lang="ts">
import { X } from '@lucide/vue'
import type { ArticlePage } from '~/utils/notebook'

const route = useRoute()
watch(() => route.query, () => window.scrollTo(0, 0))
const filters = [
  { name: '全部', key: '' },
  { name: '精选', key: 'featured' },
  { name: '技术笔记', key: 'notes' },
  { name: '项目记录', key: 'projects' },
]
const selected = computed(() => filters.find(item => item.key === route.query.type)?.key || '')
const tag = computed(() => typeof route.query.tag === 'string' ? route.query.tag : '')
const keyword = computed(() => typeof route.query.q === 'string' ? route.query.q.trim() : '')
const filtered = computed(() => selected.value || tag.value || keyword.value)
const query = computed(() => {
  const page = Number(route.query.page)
  return {
    page: Number.isInteger(page) && page > 0 && page <= 2147483647 ? page : 1,
    type: selected.value, tag: tag.value, q: keyword.value,
  }
})
const { data: feed, error } = await useFetch<ArticlePage>(usePublicApi('feed'), { key: 'public:feed', query })
usePublicHead(() => {
  const page = filtered.value ? 1 : feed.value?.page || 1
  return {
    path: page > 1 ? '/articles?page=' + page : '/articles',
    title: page > 1 ? '文章 · 第 ' + page + ' 页' : '文章',
    description: '浏览技术笔记与项目记录，按标签筛选或搜索文章。',
    noindex: Boolean(filtered.value || error.value),
  }
})
</script>

<template>
  <div class="inner">
    <PageHeading title="文章" />
    <div v-if="feed?.total || filtered" class="tools">
      <div v-if="tag || keyword" class="filter">
        <NuxtLink to="/articles" title="清除筛选">{{ tag ? '#' + tag : '搜索「' + keyword + '」' }} <X :size="16" aria-label="清除筛选" /></NuxtLink>
      </div>
      <nav v-else class="tabs" aria-label="按类型筛选">
        <NuxtLink v-for="filter in filters" :key="filter.key"
          :to="{ path: '/articles', query: filter.key ? { type: filter.key } : {} }"
          :aria-current="selected === filter.key ? 'true' : 'false'">
          {{ filter.name }}
        </NuxtLink>
      </nav>
      <span v-if="feed?.total" class="count">{{ feed.total }} 篇</span>
    </div>
    <p v-if="error" class="empty">暂时无法加载文章，请稍后再试。</p>
    <template v-else-if="feed?.items.length">
      <PostList :articles="feed.items" :query="keyword" show-pins />
      <ArticlePager :page="feed.page" :pages="Math.ceil(feed.total / feed.pageSize)" />
    </template>
    <div v-else-if="filtered" class="empty">
      <p>{{ keyword || tag ? '没有匹配的文章。' : '这个分类还没有文章。' }}</p>
      <NuxtLink class="text-link" to="/articles">查看全部文章</NuxtLink>
    </div>
    <EmptyCollection v-else>暂时没有公开的文章。</EmptyCollection>
  </div>
</template>

<style scoped>
.tools { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.count { font-size: 14px; color: var(--muted); white-space: nowrap; }
.filter { min-width: 0; padding-bottom: 16px; overflow-wrap: anywhere; }
.filter a { display: inline-flex; align-items: center; gap: 10px; padding: 7px 13px; min-height: 42px; background: var(--pale); color: var(--accent); border-radius: 8px; font-size: 14px; }
.filter a:hover { background: var(--line); }
@media (max-width: 450px) {
  .tabs { gap: 12px; }
  .tabs a { font-size: 14px; }
  .count { font-size: 12px; }
}
@media (max-width: 350px) { .tools { flex-wrap: wrap; } }
</style>
