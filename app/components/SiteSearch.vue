<script setup lang="ts">
import { ArrowUpRight, BookMarked, CircleX, FileText, Layers, Search } from '@lucide/vue'

import type { ArticlePage, ArticleSummary } from '~/utils/notebook'

const { projects, series, projectById } = usePortfolio()
const router = useRouter()
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const query = ref('')
const cursor = ref(0)
const scope = ref('全部')
const words = computed(() => searchWords(query.value))
const active = ref(false)
const { data, status, execute, clear } = useAsyncData('public:search', async (_, { signal }) => {
  if (!active.value) return { items: [], total: 0 }
  const q = query.value.trim()
  if (q) return $fetch<ArticlePage>('/api/feed', { query: { q }, signal })
  const items = await $fetch<ArticleSummary[]>('/api/feed/recent', { signal })
  return { items, total: items.length }
}, { server: false, immediate: false })
const showArticles = computed(() => scope.value === '全部' || scope.value === '文章')
const searching = computed(() => showArticles.value && (status.value === 'pending' || status.value === 'idle'))
const more = computed(() => showArticles.value && (data.value?.total ?? 0) > (data.value?.items.length ?? 0))

function detail(...fields: string[]) {
  if (!words.value.length) return ''
  const hit = fields.find(text => text && matchingWord(text, words.value))
  return excerpt(hit || fields[0] || '', words.value)
}

function articleDetail(post: ArticleSummary) {
  if (!words.value.length) return ''
  const project = projectById(post.project)?.name
  const tags = post.tags.map(tag => '#' + tag).join(' · ')
  if (project && matchingWord(project, words.value)) return '所属项目 · ' + project
  return detail(post.summary, tags)
}

function matches(...fields: string[]) {
  const text = fields.join(' ').toLowerCase()
  return words.value.every(word => text.includes(word))
}

const groups = computed(() => {
  const articles = (data.value?.items ?? []).map(post => {
    const { to, snippet } = articleResult(post, words.value)
    return { title: post.title, to, kind: '文章', detail: snippet || articleDetail(post) }
  })
  const collections = series.value.filter(item => matches(item.name, item.summary)).map(item => ({
    title: item.name, to: '/series/' + item.id, kind: '专栏', detail: detail(item.summary),
  }))
  const works = projects.value.filter(p => matches(p.name, p.title, p.summary, p.note, ...p.stack)).map(p => ({
    title: [p.name, p.title].filter(Boolean).join(' · '), to: '/projects/' + p.id, kind: '项目',
    detail: detail(p.summary, p.note, p.stack.join(' · ')),
  }))
  return [
    { name: '文章', items: articles, count: data.value?.total ?? 0 },
    { name: '专栏', items: collections, count: collections.length },
    { name: '项目', items: works, count: works.length },
  ]
})
const scopes = computed(() => [
  { name: '全部', count: groups.value.reduce((sum, group) => sum + group.count, 0) },
  ...groups.value,
])
const results = computed(() => searching.value ? [] : groups.value.flatMap(group =>
  scope.value === '全部' || group.name === scope.value ? group.items : []))

const hint = computed(() => {
  if (searching.value) return '正在搜索…'
  if (showArticles.value && status.value === 'error') return '文章搜索暂时不可用'
  if (!results.value.length) {
    if (!words.value.length) return '暂时没有可以搜索的文章或项目。'
    return scope.value === '全部' ? '没有匹配的内容，换个关键词试试。' : '没有匹配的' + scope.value + '，试试其他分类。'
  }
  if (!words.value.length) return series.value.length ? '最近文章、专栏与项目' : '最近文章与项目'
  return ''
})

function selectScope(name: string) {
  scope.value = name
  input.value?.focus()
}

function open() {
  query.value = ''
  scope.value = '全部'
  active.value = true
  dialog.value?.showModal()
  input.value?.focus()
}

function move(step: number) {
  const count = results.value.length
  if (!count) return
  cursor.value = (cursor.value + step + count) % count
  dialog.value?.querySelector('#match-' + cursor.value)?.scrollIntoView({ block: 'nearest' })
}

function onKey(event: KeyboardEvent) {
  if (event.isComposing || !['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  if (event.key !== 'Enter') return move(event.key === 'ArrowDown' ? 1 : -1)
  const match = results.value[cursor.value]
  if (match) {
    dialog.value?.close()
    navigateTo(match.to)
  }
}

watch([active, query], (_, __, onCleanup) => {
  if (!words.value.length) scope.value = '全部'
  clear()
  if (!active.value) return
  const timer = setTimeout(() => execute(), query.value.trim() ? 160 : 0)
  onCleanup(() => clearTimeout(timer))
})
watch(results, () => {
  cursor.value = 0
  dialog.value?.querySelector('#matches')?.scrollTo(0, 0)
})
watch(() => router.currentRoute.value.fullPath, () => dialog.value?.close(), { flush: 'sync' })
defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" aria-label="全站搜索" @close="active = false" @click.self="dialog?.close()">
    <div class="search-inner">
      <div class="search-field">
        <Search :size="21" />
        <input ref="input" v-model="query" type="text" enterkeyhint="search" maxlength="100" :placeholder="series.length ? '搜索文章、标签、专栏和项目' : '搜索文章、标签和项目'"
          :aria-label="series.length ? '搜索文章、标签、专栏和项目' : '搜索文章、标签和项目'" autocomplete="off" role="combobox" aria-expanded="true"
          aria-controls="matches" :aria-activedescendant="results.length ? 'match-' + cursor : undefined"
          @keydown="onKey">
        <button v-if="query" class="icon-button" aria-label="清空关键词" @click="query = ''; input?.focus()">
          <CircleX :size="17" />
        </button>
        <button class="cancel" aria-label="关闭搜索" @click="dialog?.close()">取消</button>
      </div>
      <div v-if="words.length" class="scopes" role="group" aria-label="搜索范围">
        <button v-for="tab in scopes" :key="tab.name" :aria-pressed="scope === tab.name" @click="selectScope(tab.name)">
          {{ tab.name }}<span class="numerals">{{ searching ? '·' : tab.count }}</span>
        </button>
      </div>
      <p role="status" :class="{ empty: !results.length && !searching, 'sr-only': !hint }">
        {{ hint || '找到 ' + scopes.find(tab => tab.name === scope)?.count + ' 条结果' }}
      </p>
      <div id="matches" role="listbox" aria-label="搜索结果">
        <NuxtLink v-for="(item, index) in results" :id="'match-' + index" :key="typeof item.to === 'string' ? item.to : item.to.path"
          :to="item.to" :aria-selected="cursor === index" tabindex="-1" role="option"
          @pointermove="cursor = index" @click="dialog?.close()">
          <FileText v-if="item.kind === '文章'" :size="17" />
          <BookMarked v-else-if="item.kind === '专栏'" :size="17" />
          <Layers v-else :size="17" />
          <div class="result-text">
            <span><SearchText :text="item.title" :words="words" /></span>
            <p v-if="item.detail"><SearchText :text="item.detail" :words="words" /></p>
          </div>
          <small>{{ item.kind }}</small><ArrowUpRight :size="15" />
        </NuxtLink>
      </div>
      <NuxtLink v-if="more" class="more" :to="{ path: '/articles', query: { q: query.trim() } }"
        @click="dialog?.close()">查看全部 {{ data?.total }} 篇匹配文章 <ArrowUpRight :size="15" /></NuxtLink>
      <footer v-if="results.length"><span>↑ ↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span></footer>
    </div>
  </dialog>
</template>

<style scoped>
dialog { padding: 0; border: 0; background: var(--panel); width: min(668px, 92vw); max-height: 84dvh; margin: 10dvh auto auto;
  border-radius: 12px; color: var(--ink); box-shadow: 0 24px 100px #13275040; }
dialog::backdrop { background: #192e5544; backdrop-filter: blur(9px); }
.search-inner { display: flex; flex-direction: column; max-height: 84dvh; }
.search-field { display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 22px; border-bottom: 1px solid var(--line); }
input { flex: 1; min-width: 0; border: none; padding: 7px 0; outline: none; background: transparent; font-size: 17px; }
input:focus-visible { outline: none; }
.search-field button, .scopes button { color: var(--muted); }
.search-field button:hover, .scopes button:hover { color: var(--accent); }
.icon-button { margin-inline: -10px; }
.cancel { padding: 0 12px; min-height: 44px; font-size: 14px; }
.search-field:focus-within > svg { color: var(--accent); }
.scopes { display: flex; gap: 27px; padding-inline: 22px; border-bottom: 1px solid var(--hairline); }
.scopes button { display: flex; gap: 7px; align-items: center; min-height: 46px; font-size: 14px; border-bottom: 2px solid transparent; }
.scopes span { font-size: 13px; }
.scopes button[aria-pressed=true] { color: var(--accent); border-color: currentColor; font-weight: 550; }
[role=status]:where(:not(.sr-only)), footer { color: var(--muted); font-size: 13px; padding: 14px 22px 4px; }
footer { display: flex; gap: 22px; justify-content: flex-end; font-size: 12px; padding-block: 12px; border-top: 1px solid var(--hairline); }
#matches { overflow-y: auto; overscroll-behavior: contain; padding: 9px 10px; }
a { display: flex; gap: 13px; align-items: center; padding: 12px; border-radius: 6px; font-size: 15px; }
.more { justify-content: center; color: var(--accent); margin: 0 10px 6px; font-size: 14px; }
.result-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.result-text span, .result-text p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.result-text span { font: 590 16px/1.6 var(--serif); }
.result-text p { margin-top: 4px; color: var(--secondary); font-size: 13px; line-height: 1.75; }
small, a > svg { color: var(--muted); font-size: 12px; }
a[aria-selected=true] { color: var(--accent); background: var(--pale); }
a[aria-selected=true] > svg { color: inherit; }
.search-inner .empty { padding: 32px 22px 40px; font-size: 14px; }
@media (max-width: 700px) {
  footer { display: none; }
  dialog { margin-top: 4dvh; }
  .search-field { gap: 8px; padding: 6px 4px 6px 16px; }
  input { font-size: 16px; }
  .scopes { justify-content: space-between; flex-wrap: wrap; gap: 4px; padding-inline: 16px; }
  .scopes button { gap: 4px; font-size: 13px; }
  #matches { padding: 7px; }
  a { gap: 10px; padding-inline: 9px; }
  .result-text span { font-size: 15px; }
  #matches a > svg:last-child { display: none; }
}
</style>
