<script setup lang="ts">
import { ArrowUpRight, BookMarked, CircleX, FileText, Layers, Search } from '@lucide/vue'

import type { ArticlePage, ArticleSummary } from '~/utils/notebook'

const { projects, series } = usePortfolio()
const router = useRouter()
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const query = ref('')
const cursor = ref(0)
const active = ref(false)
const { data, status, execute, clear } = useAsyncData('public:search', async (_, { signal }) => {
  if (!active.value) return { items: [], total: 0 }
  const q = query.value.trim()
  if (q) return $fetch<ArticlePage>('/api/feed', { query: { q }, signal })
  const items = await $fetch<ArticleSummary[]>('/api/feed/recent', { signal })
  return { items, total: items.length }
}, { server: false, immediate: false })
const searching = computed(() => status.value === 'pending' || status.value === 'idle')
const more = computed(() => (data.value?.total ?? 0) - (data.value?.items.length ?? 0))
const results = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/)
  const articles = (data.value?.items ?? []).map(post => ({
    title: post.title, to: '/articles/' + post.id, kind: '文章',
  }))
  const works = projects.value.map(project => ({
    title: [project.name, project.title].filter(Boolean).join(' · '), to: '/projects/' + project.id, kind: '项目',
    terms: [project.name, project.title, project.summary, project.note, ...project.stack],
  }))
  const collections = series.value.map(item => ({
    title: item.name, to: '/series/' + item.id, kind: '专栏', terms: [item.name, item.summary],
  }))
  return [...articles, ...[...collections, ...works].filter(item => {
    const text = item.terms.join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  })]
})

const hint = computed(() => {
  if (searching.value) return '正在搜索…'
  if (status.value === 'error') return '文章搜索暂时不可用'
  if (!results.value.length) return query.value.trim() ? '没有匹配的内容，换个关键词试试。' : '暂时没有可以搜索的文章或项目。'
  return query.value.trim() ? '找到 ' + (results.value.length + more.value) + ' 条结果' : series.value.length ? '最近文章、专栏与项目' : '最近文章与项目'
})

function open() {
  query.value = ''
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
  cursor.value = 0
  clear()
  if (!active.value) return
  const timer = setTimeout(() => execute(), query.value.trim() ? 160 : 0)
  onCleanup(() => clearTimeout(timer))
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
      <p aria-live="polite" :class="{ empty: !results.length && !searching }">{{ hint }}</p>
      <div id="matches" role="listbox" aria-label="搜索结果">
        <NuxtLink v-for="(item, index) in results" :id="'match-' + index" :key="item.to"
          :to="item.to" :aria-selected="cursor === index" tabindex="-1" role="option"
          @pointermove="cursor = index" @click="dialog?.close()">
          <FileText v-if="item.kind === '文章'" :size="17" />
          <BookMarked v-else-if="item.kind === '专栏'" :size="17" />
          <Layers v-else :size="17" />
          <span>{{ item.title }}</span><small>{{ item.kind }}</small><ArrowUpRight :size="15" />
        </NuxtLink>
      </div>
      <NuxtLink v-if="more > 0" class="more" :to="{ path: '/articles', query: { q: query.trim() } }"
        @click="dialog?.close()">查看全部 {{ data?.total }} 篇匹配文章 <ArrowUpRight :size="15" /></NuxtLink>
      <footer v-if="results.length">↑ ↓ 选择　 Enter 打开　 Esc 关闭</footer>
    </div>
  </dialog>
</template>

<style scoped>
dialog { padding: 0; border: 0; background: var(--panel); width: min(630px, 92vw); max-height: 84dvh; margin: 11dvh auto auto;
  border-radius: 10px; color: var(--ink); box-shadow: 0 24px 100px #13275040; }
dialog::backdrop { background: #192e5544; backdrop-filter: blur(9px); }
.search-field { display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 22px; border-bottom: 1px solid var(--line); }
input { flex: 1; min-width: 0; border: none; padding: 7px 0; outline: none; background: transparent; font-size: 17px; }
input:focus-visible { outline: none; }
.search-field button { color: var(--muted); }
.search-field button:hover { color: var(--accent); }
.icon-button { margin-inline: -10px; }
.cancel { padding: 0 12px; min-height: 44px; font-size: 14px; }
small { color: var(--muted); font-size: 12px; }
.search-field:focus-within { border-bottom-color: var(--accent); }
p, footer { color: var(--muted); font-size: 13px; padding: 14px 22px 8px; }
footer { text-align: right; font-size: 12px; padding-block: 12px; border-top: 1px solid var(--hairline); }
#matches { max-height: 46dvh; overflow-y: auto; padding: 0 10px 9px; }
a { display: flex; gap: 13px; align-items: center; padding: 12px; border-radius: 5px; font-size: 15px; }
.more { color: var(--accent); margin: 0 10px 6px; font-size: 14px; }
a span { flex: 1; overflow-wrap: anywhere; }
a[aria-selected=true] { color: var(--accent); background: var(--pale); }
.empty { font-size: 14px; padding: 32px 16px 50px; }
@media (max-width: 700px) {
  footer { display: none; }
  dialog { margin-top: 4dvh; }
  .search-field { gap: 8px; padding: 6px 4px 6px 16px; }
  input { font-size: 16px; }
  a { gap: 10px; padding-inline: 9px; }
  #matches a > svg:last-child { display: none; }
}
</style>
