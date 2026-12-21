<script setup lang="ts">
import { ChevronDown, Laptop, Trash2 } from '@lucide/vue'
import { localDrafts, replaceLocalDraft, type LocalDraft } from '~/utils/localDrafts'

const props = defineProps<{ articleId?: string, entries?: Record<string, unknown> }>()
const emit = defineEmits<{ resume: [draft: LocalDraft] }>()
const route = useRoute()
const copies = shallowRef<LocalDraft[]>([])
const pending = ref<LocalDraft>()
const error = ref(false)
const title = (copy: LocalDraft) => copy.form.title.trim() || '未命名草稿'
const anchor = (copy: LocalDraft) => 'local-' + copy.key
function destination(copy: LocalDraft) {
  const id = props.entries?.[copy.id] ? copy.id : 'new'
  return '/admin/write/' + id + '#' + anchor(copy)
}

async function load() {
  try {
    const list = await localDrafts()
    error.value = false
    copies.value = list.filter(copy => !props.articleId || copy.id === props.articleId
      || (props.articleId === 'new' && (!copy.version || route.hash === '#' + anchor(copy))))
  } catch {
    error.value = true
  }
}

async function discard(copy: LocalDraft) {
  try {
    await replaceLocalDraft(copy.key)
    copies.value = copies.value.filter(item => item.key !== copy.key)
  } catch {
    error.value = true
  }
  pending.value = undefined
}

function refresh() {
  if (!document.hidden) load()
}

onMounted(() => {
  load()
  document.addEventListener('visibilitychange', refresh)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', refresh))
</script>

<template>
  <p v-if="error" class="storage-error" role="status">无法访问本机暂存，仍可在线保存草稿。</p>
  <details v-else-if="copies.length" class="local" :open="!!articleId">
    <summary>
      <Laptop :size="17" /> 本机暂存 · {{ copies.length }} 份
      <span>未同步，仅在此浏览器保留 7 天，退出登录时清除。</span>
      <ChevronDown :size="16" />
    </summary>
    <div v-for="copy in copies" :id="anchor(copy)" :key="copy.key" class="copy">
      <div>
        <strong>{{ title(copy) }}</strong>
        <time>{{ new Date(copy.savedAt).toLocaleString('zh-CN', { hour12: false }) }}</time>
      </div>
      <p>{{ copy.form.body.trim().slice(0, 68) || '暂无正文' }}</p>
      <button v-if="articleId" @click="emit('resume', copy)">恢复到编辑器</button>
      <NuxtLink v-else :to="destination(copy)">查看暂存</NuxtLink>
      <button class="icon-button" :aria-label="'移除暂存 ' + title(copy)" @click="pending = copy"><Trash2 :size="16" /></button>
    </div>
  </details>
  <ConfirmAction v-if="pending" action="移除暂存" :name="title(pending)" :busy="false" danger
    @cancel="pending = undefined" @confirm="discard(pending)">
    只删除这份本机副本，服务器上的草稿和发布稿不受影响。
  </ConfirmAction>
</template>

<style scoped>
.local { background: #f1f6ff; border: 1px solid #dbe6fa; border-radius: 12px; margin-bottom: 18px; padding: 0 17px; font-size: 14px; }
summary, .copy { display: flex; gap: 11px; align-items: center; padding: 13px 0; color: var(--accent); }
summary { cursor: pointer; flex-wrap: wrap; row-gap: 4px; font-weight: 550; }
summary::-webkit-details-marker { display: none; }
summary svg:last-child { margin-left: auto; }
[open] summary svg:last-child { transform: rotate(180deg); }
.copy { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 4px 12px; border-top: 1px solid #dbe6fa; scroll-margin: 140px; }
.copy:target strong { color: var(--accent); }
.copy > div { grid-area: 1 / 1; display: flex; align-items: baseline; gap: 0 12px; min-width: 0; color: var(--ink); }
.copy time { flex: none; font-variant-numeric: tabular-nums; }
.copy p { grid-column: 1; grid-row: 2; }
.copy :is(strong, p) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; }
.copy p, .copy time, summary span, .storage-error { font-size: 13px; color: var(--muted); font-weight: 400; }
.copy button, .copy a { grid-row: 1 / 3; padding-block: 6px; }
.copy .icon-button { color: var(--muted); width: 28px; }
.copy .icon-button:hover { color: #bc3329; }
.storage-error { margin-bottom: 14px; }
@media (max-width: 620px) {
  .local { padding-inline: 12px; }
  summary span { order: 1; width: 100%; }
  .copy { gap: 4px 6px; font-size: 13px; }
  .copy > div { display: block; }
  .copy time { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12px; }
  .copy button, .copy a { grid-row: 1; }
  .copy p { grid-column: 1 / -1; }
}
</style>
