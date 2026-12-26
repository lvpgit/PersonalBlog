<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import type { SeriesDetail } from '~/utils/notebook'

const props = defineProps<{ seriesId: string, postId: string, visible: boolean }>()
const emit = defineEmits<{ navigate: [] }>()
const { data: series, error, refresh, status } = useFetch<SeriesDetail>(usePublicApi('series/' + encodeURIComponent(props.seriesId)), {
  key: 'public:reader-series:' + props.seriesId, server: false, retry: 0,
})
const { progress } = useSeriesProgress(series)
const list = ref<HTMLOListElement>()

watch([series, list, () => props.visible, () => props.postId], () => {
  const current = list.value?.querySelector<HTMLElement>('[aria-current]')
  if (props.visible && list.value && current) list.value.scrollTop = current.offsetTop - (list.value.clientHeight - current.offsetHeight) / 2
}, { flush: 'post' })
</script>

<template>
  <nav aria-label="专栏篇目" class="series-outline">
    <p v-if="error" role="status">篇目加载失败，<button type="button" @click="refresh()">重试</button></p>
    <template v-else-if="series">
      <NuxtLink class="series-title" :to="'/series/' + series.id" @click="emit('navigate')">
        <span>{{ series.name }}</span><ArrowUpRight :size="15" />
      </NuxtLink>
      <ol ref="list">
        <li v-for="(post, index) in series.chapters" :key="post.id">
          <div v-if="post.id === postId" aria-current="page">
            <span>{{ post.title }}</span><small>本篇</small>
          </div>
          <NuxtLink v-else :to="'/articles/' + post.id" no-prefetch @click="emit('navigate')">
            <span>{{ post.title }}</span>
            <small v-if="progress?.positions[index]">{{ progress.positions[index] === 100 ? '已读' : progress.positions[index] + '%' }}</small>
          </NuxtLink>
        </li>
      </ol>
    </template>
    <p v-else-if="status === 'pending'" role="status">正在加载篇目…</p>
  </nav>
</template>

<style scoped>
.series-outline { margin: 8px 0 20px; font-size: 14px; line-height: 1.6; }
.series-title, p { display: flex; align-items: center; color: var(--muted); min-height: 38px; font-size: 13px; gap: 5px; }
.series-title span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.series-title svg { flex: none; }
ol { position: relative; overflow-y: auto; max-height: calc(var(--outline-height) - 38px); scrollbar-width: thin; margin: 0; padding: 0; list-style: none; counter-reset: article; }
li > * { display: grid; grid-template-columns: 22px 1fr auto; align-items: baseline; padding: 10px 0; overflow-wrap: anywhere; }
li > *::before { counter-increment: article; content: counter(article, decimal-leading-zero); font: 12px var(--mono); }
small { color: var(--muted); font-size: 12px; margin-left: 7px; }
[aria-current], [aria-current] small, button { color: var(--accent); font-weight: 560; }
a:focus-visible { outline-offset: -2px; }
@media (max-width: 1000px) {
  .series-outline { margin: 6px 0 0; }
  .series-title, p { min-height: 44px; }
  ol { overscroll-behavior: contain; }
  li > * { padding-block: 12px; grid-template-columns: 27px 1fr auto; }
}
</style>
