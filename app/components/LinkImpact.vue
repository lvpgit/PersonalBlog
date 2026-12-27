<script setup lang="ts">
import type { ReferenceReport } from '~/utils/references'

const props = defineProps<{ path: string, hide?: boolean }>()
const { data, status, refresh } = useFetch<ReferenceReport>('/api/admin/links/references', {
  key: 'studio-link-impact:' + props.path + (props.hide ? ':hide' : ''),
  query: { impact: props.path, hide: props.hide }, retry: 0, getCachedData: () => undefined,
})
const loading = computed(() => status.value === 'pending' || status.value === 'idle')
const count = computed(() => data.value?.sources.reduce((sum, item) => sum + item.links.length, 0))
defineExpose({ loading })
</script>

<template>
  <div v-if="loading || status === 'error' || count" class="impact" role="status">
    <template v-if="loading">正在检查其他公开文章中的引用…</template>
    <template v-else-if="status === 'error'">
      未能确认引用影响。可<button type="button" class="text-link" @click="refresh()">重新检查</button>或继续操作。
    </template>
    <template v-else-if="data">
      <strong>{{ data.sources.length }} 篇公开文章中的 {{ count }} 处链接将失效</strong>
      <ul>
        <li v-for="source in data.sources" :key="source.id">
          <span>{{ source.title }}</span><small>{{ source.links.length }} 处</small>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.impact { margin-top: 12px; font-size: 13px; color: var(--secondary); line-height: 1.65; }
.impact strong { color: #984b23; font-weight: 600; }
ul { padding: 5px 12px; background: var(--paper); border-radius: 8px; max-height: 130px; overflow-y: auto; margin: 7px 0 0; }
li { padding: 6px 0; display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
li + li { border-top: 1px solid var(--line); }
span { overflow-wrap: anywhere; }
small { white-space: nowrap; color: var(--muted); font-size: 12px; }
</style>
