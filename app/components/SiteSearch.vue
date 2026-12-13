<script setup lang="ts">
import { ArrowUpRight, FileText, Layers, Search, X } from '@lucide/vue'

import type { ArticleSummary } from '~/utils/notebook'

const { projects } = usePortfolio()
const { posts } = useNotebook()
const router = useRouter()
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const query = ref('')
const cursor = ref(0)
const matches = ref<ArticleSummary[]>([])
const searching = ref(false)
const failed = ref(false)
const results = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/)
  const articles = (query.value.trim() ? matches.value : posts.value.slice(0, 3)).map(post => ({
    title: post.title, to: '/articles/' + post.id, kind: '文章',
  }))
  const works = projects.value.map(project => ({
    title: [project.name, project.title].filter(Boolean).join(' · '), to: '/projects/' + project.id, kind: '项目',
    terms: [project.name, project.title, project.summary, project.note, ...project.stack],
  }))
  return [...articles, ...works.filter(item => {
    const text = item.terms.join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  })]
})

function open() {
  query.value = ''
  cursor.value = 0
  dialog.value?.showModal()
  input.value?.focus()
}

function move(step: number) {
  const count = results.value.length
  if (!count) return
  cursor.value = (cursor.value + step + count) % count
  dialog.value?.querySelector('#match-' + cursor.value)?.scrollIntoView({ block: 'nearest' })
}

function choose() {
  const match = results.value[cursor.value]
  if (match) {
    dialog.value?.close()
    navigateTo(match.to)
  }
}

watch(query, (value, _, onCleanup) => {
  cursor.value = 0
  failed.value = false
  matches.value = []
  const q = value.trim()
  searching.value = !!q
  if (!q) return
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      matches.value = await $fetch<ArticleSummary[]>('/api/articles', { query: { q }, signal: controller.signal })
    } catch {
      if (!controller.signal.aborted) failed.value = true
    } finally {
      if (!controller.signal.aborted) searching.value = false
    }
  }, 160)
  onCleanup(() => { clearTimeout(timer); controller.abort() })
})
watch(() => router.currentRoute.value.fullPath, () => dialog.value?.close(), { flush: 'sync' })
defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" aria-label="全站搜索" @click.self="dialog?.close()">
    <div class="search-inner">
      <div class="search-field">
        <Search :size="21" />
        <input ref="input" v-model="query" type="search" maxlength="100" placeholder="搜索文章、标签和项目"
          aria-label="搜索文章、标签和项目" autocomplete="off" role="combobox" aria-expanded="true"
          aria-controls="matches" :aria-activedescendant="results.length ? 'match-' + cursor : undefined"
          @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="!$event.isComposing && choose()">
        <button class="icon-button" aria-label="关闭搜索" @click="dialog?.close()"><X :size="20" /></button>
      </div>
      <p aria-live="polite">{{ searching ? '正在搜索…' : failed ? '文章搜索暂时不可用' : query.trim() ? '找到 ' + results.length + ' 条结果' : '最近文章与项目' }}</p>
      <div id="matches" role="listbox" aria-label="搜索结果">
        <NuxtLink v-for="(item, index) in results" :id="'match-' + index" :key="item.to"
          :to="item.to" :aria-selected="cursor === index" tabindex="-1" role="option"
          @mouseenter="cursor = index" @click="dialog?.close()">
          <FileText v-if="item.kind === '文章'" :size="17" /><Layers v-else :size="17" />
          <span>{{ item.title }}</span><ArrowUpRight :size="15" />
        </NuxtLink>
      </div>
      <div v-if="!results.length && !searching && !failed" class="empty">没有匹配的内容，试试「Java」或「Needle」。</div>
      <footer>↑ ↓ 选择　 Enter 打开　 Esc 关闭</footer>
    </div>
  </dialog>
</template>

<style scoped>
dialog { padding: 0; border: 0; background: #fcfdff; width: min(630px, 92vw); max-height: 84dvh; margin: 11dvh auto auto;
  border-radius: 19px; color: var(--ink); box-shadow: 0 24px 100px #13275040; }
dialog::backdrop { background: #192e5544; backdrop-filter: blur(9px); }
.search-field { display: flex; align-items: center; gap: 14px; padding: 12px 12px 12px 22px; border-bottom: 1px solid var(--line); }
input { flex: 1; min-width: 0; border: none; padding: 7px 0; outline: none; background: transparent; font-size: 17px; }
input:focus-visible { outline: none; }
.search-field:focus-within { border-bottom-color: var(--accent); }
p, footer { color: var(--muted); font-size: 13px; padding: 14px 22px 8px; }
footer { text-align: right; font-size: 12px; padding-block: 12px; border-top: 1px solid var(--hairline); }
#matches { max-height: 46dvh; overflow-y: auto; padding: 0 10px 9px; }
a { display: flex; gap: 13px; align-items: center; padding: 12px; border-radius: 9px; font-size: 15px; }
a span { flex: 1; overflow-wrap: anywhere; }
a[aria-selected=true] { color: var(--accent); background: #eaf1ff; }
.empty { font-size: 14px; padding: 32px 16px 50px; }
@media (max-width: 700px) {
  footer { display: none; }
  dialog { margin-top: 4dvh; }
  .search-field { gap: 10px; padding: 8px 6px 8px 16px; }
}
</style>
