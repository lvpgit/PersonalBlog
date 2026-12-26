<script setup lang="ts">
import { ChevronDown, RotateCcw, Search, X } from '@lucide/vue'
import type { ArticlePage } from '~/utils/notebook'

definePageMeta({ scrollToTop: () => !history.state?.restoreFeed })
const route = useRoute()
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
const scope = computed(() => ({ type: selected.value || undefined, q: keyword.value || undefined }))
const query = computed(() => {
  const page = Number(route.query.page)
  return {
    page: Number.isInteger(page) && page > 0 && page <= 2147483647 ? page : 1,
    ...scope.value, tag: tag.value || undefined,
  }
})

function target(change: { type?: string, tag?: string, q?: string }) {
  return { path: '/articles', query: { ...scope.value, tag: tag.value || undefined, ...change } }
}

const input = ref<HTMLInputElement>()
const search = ref(keyword.value)
function submit(value: string) {
  search.value = value.trim()
  return navigateTo(target({ q: search.value || undefined }))
}

// 浏览器后退由路由恢复滚动，阅读页的返回链接也要回到原来的列表位置。
const place = useFeedPosition()
const returning = import.meta.client && place.value.path === route.fullPath
  && (history.state?.restoreFeed || history.state?.forward?.startsWith('/articles/'))
const expanded = ref(!!returning && place.value.expanded)
onBeforeRouteLeave((to, from) => {
  if (to.path.startsWith('/articles/')) place.value = { path: from.fullPath, top: scrollY, expanded: expanded.value }
})
onMounted(() => {
  if (history.state?.restoreFeed) {
    history.replaceState({ ...history.state, restoreFeed: false }, '')
    window.scrollTo(0, returning ? place.value.top : 0)
  }
})
watch(() => route.query, () => {
  search.value = keyword.value
  expanded.value = false
  window.scrollTo(0, 0)
})

const [{ data: feed, error }, { data: tags }] = await Promise.all([
  useFetch<ArticlePage>(usePublicApi('feed'), { key: 'public:feed', query }),
  useFetch<{ name: string, total: number }[]>(usePublicApi('feed/tags'), { key: 'public:feed-tags', query: scope }),
])
// 选中的标签始终可见，即使其他筛选条件下没有匹配文章。
const topics = computed(() => {
  const all = tags.value || []
  if (!tag.value) return all
  const current = all.find(item => item.name === tag.value) || { name: tag.value, total: feed.value?.total ?? 0 }
  return [current, ...all.filter(item => item !== current)]
})

const tagBar = useTemplateRef('tagBar')
function toggleTags(event: MouseEvent) {
  // 键盘展开后从新增的第一项继续浏览。
  const first = !event.detail && !expanded.value && Array.from(tagBar.value!.querySelectorAll('a')).find(a => !a.offsetWidth)
  expanded.value = !expanded.value
  if (first) nextTick(() => first.focus())
}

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
    <header class="feed-heading">
      <h1 class="heading">文章</h1>
      <template v-if="feed?.total || filtered">
        <span v-if="feed" class="count" role="status">{{ feed.total }} 篇</span>
        <form role="search" aria-label="文章搜索" action="/articles" @submit.prevent="submit(search)">
          <input v-if="selected" type="hidden" name="type" :value="selected">
          <input v-if="tag" type="hidden" name="tag" :value="tag">
          <button type="submit" aria-label="提交搜索"><Search :size="18" /></button>
          <input ref="input" v-model="search" name="q" type="text" enterkeyhint="search" maxlength="100"
            aria-label="搜索文章" placeholder="搜索文章">
          <button v-if="search || keyword" type="button" aria-label="清除文章关键词" @click="submit(''); input?.focus()">
            <X :size="16" />
          </button>
        </form>
      </template>
    </header>
    <div v-if="feed?.total || filtered" class="tools">
      <nav class="tabs" aria-label="按类型筛选">
        <NuxtLink v-for="filter in filters" :key="filter.key"
          :to="target({ type: filter.key || undefined })" :aria-current="selected === filter.key ? 'true' : 'false'">
          {{ filter.name }}
        </NuxtLink>
      </nav>
      <NuxtLink v-if="filtered" class="reset" to="/articles" aria-label="清除筛选">
        <RotateCcw :size="15" /><span>清除筛选</span>
      </NuxtLink>
    </div>
    <nav v-if="topics.length" ref="tagBar" class="topics" :class="{ expanded }" aria-label="按标签筛选">
      <NuxtLink v-for="item in expanded ? topics : topics.slice(0, 8)" :key="item.name"
        :to="target({ tag: item.name === tag ? undefined : item.name })"
        :aria-current="item.name === tag ? 'true' : 'false'"
        :aria-label="(item.name === tag ? '取消标签 ' : '') + item.name + '，' + item.total + ' 篇'">
        <span>{{ item.name }}</span><small class="numerals">{{ item.total }}</small>
        <X v-if="item.name === tag" :size="14" />
      </NuxtLink>
      <button type="button" :aria-expanded="expanded" @click="toggleTags">
        {{ expanded ? '收起标签' : '更多标签' }}<ChevronDown :size="15" />
      </button>
    </nav>
    <p v-if="error" class="empty">暂时无法加载文章，请稍后再试。</p>
    <template v-else-if="feed?.items.length">
      <PostList :articles="feed.items" :filters="scope" show-pins />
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
.feed-heading, form, .tools, .reset, .topics, .topics a, button { display: flex; align-items: center; }
.feed-heading { gap: 14px; margin-bottom: 20px; }
.count, .reset, form, .topics button, small { color: var(--muted); }
.count { font-size: 14px; white-space: nowrap; }
form { width: min(28%, 300px); margin-left: auto; border-bottom: 1px solid var(--rule); }
form:focus-within { border-color: var(--accent); }
button { justify-content: center; min-height: 42px; }
form button { width: 36px; flex: none; }
form input { width: 100%; min-width: 0; background: transparent; border: 0; padding: 6px 4px; font-size: 16px; color: var(--ink); }
form input:focus-visible { outline: none; }
.tools { justify-content: space-between; gap: 10px; }
.reset, .topics button { gap: 6px; font-size: 14px; min-height: 42px; }
.topics { gap: 2px 22px; flex-wrap: wrap; padding-block: 10px; border-top: 1px solid var(--line); }
.topics a { min-width: 0; max-width: 100%; gap: 7px; font-size: 15px; color: var(--secondary); min-height: 38px; }
.topics a span { overflow-wrap: anywhere; }
small { flex: none; font-size: 14px; }
.topics a[aria-current=true] { background: var(--pale); padding-inline: 12px; border-radius: 6px; }
.topics a:is(:hover, [aria-current=true]), .topics button:hover, form:focus-within button, form button:hover { color: var(--accent); }
.topics a[aria-current=true] small { color: inherit; }
.topics button { display: none; }
.expanded button svg { transform: rotate(180deg); }
.topics:not(.expanded) a:nth-of-type(n + 8) { display: none; }
.topics a:nth-of-type(8) ~ button { display: flex; }
@media (max-width: 1000px) {
  form { width: 36%; }
  .topics { column-gap: 19px; }
  .topics:not(.expanded) a:nth-of-type(n + 6) { display: none; }
  .topics a:nth-of-type(6) ~ button { display: flex; }
}
@media (max-width: 750px) {
  .feed-heading { gap: 10px; margin-bottom: 10px; }
  form { width: 48%; }
  .count, .reset { font-size: 13px; }
  .topics { padding-block: 6px; column-gap: 18px; }
  .topics a { font-size: 14px; min-height: 42px; gap: 5px; }
  .topics:not(.expanded) a:nth-of-type(n + 4) { display: none; }
  .topics a:nth-of-type(4) ~ button { display: flex; }
}
@media (max-width: 450px) {
  .tabs { gap: 13px; }
  .tabs a { font-size: 14px; }
  .topics { column-gap: 15px; }
}
@media (max-width: 365px) {
  .reset { width: 36px; justify-content: center; }
  .reset span { display: none; }
  .topics:not(.expanded) a:nth-of-type(n + 3) { display: none; }
  .topics a:nth-of-type(3) ~ button { display: flex; }
}
</style>
