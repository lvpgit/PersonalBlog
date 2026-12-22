<script setup lang="ts">
import { ChevronDown, ChevronUp, GripVertical, Minus, Plus } from '@lucide/vue'
import type { ManagedChapter, ManagedSeries } from '~/utils/notebook'

const props = defineProps<{
  item: ManagedSeries
  source: ManagedChapter[]
}>()
const emit = defineEmits<{ close: [], saved: [] }>()
const { send } = useStudio()
const { $notify } = useNuxtApp()
// 保留打开时的目录作为保存依据，其他窗口更新时由服务端核对。
const source = props.source
const chapters = ref([...source])
const query = ref('')
const keyword = useStudioKeyword(query)
const busy = ref(false)
const error = ref('')
const dragging = ref<number>()
const { managedById } = usePortfolio()
function privateReason(post: ManagedChapter) {
  return post.withdrawn ? '已撤回' : managedById(post.project)?.hidden ? '项目隐藏' : ''
}

const adding = ref(!source.length)
const page = ref(1)
const candidates = ref<ManagedChapter[]>([])
const { data, status, refresh } = useAsyncData('studio-series-candidates', (_, { signal }) =>
  $fetch<{ items: ManagedChapter[], more: boolean }>('/api/admin/series/candidates', {
    query: { q: keyword.value, page: page.value }, signal,
  }), { immediate: adding.value, getCachedData: () => undefined })
watch(data, result => {
  if (result) candidates.value = page.value === 1 ? result.items : [...candidates.value, ...result.items]
})
watch(adding, open => {
  if (open && status.value === 'idle') refresh()
})
watch(keyword, () => {
  page.value = 1
  refresh()
})
function more() {
  page.value++
  refresh()
}
const available = computed(() => {
  const selected = new Set(chapters.value.map(p => p.id))
  const term = keyword.value.toLowerCase()
  return [...source, ...candidates.value].filter(post => !selected.has(post.id) && post.title.toLowerCase().includes(term))
})
const dirty = computed(() => source.length !== chapters.value.length || source.some((p, i) => p.id !== chapters.value[i]?.id))
const locked = useUnsavedChanges(dirty)

function move(from: number | undefined, to: number) {
  dragging.value = undefined
  if (from === undefined || from === to || busy.value) return
  const [item] = chapters.value.splice(from, 1)
  chapters.value.splice(to, 0, item!)
}

async function save() {
  busy.value = true
  error.value = ''
  try {
    await send('admin/series/' + props.item.id + '/chapters', {
      before: source.map(p => p.id), ids: chapters.value.map(p => p.id),
    })
    await refreshNuxtData('studio-series/counts')
    $notify('series')
    emit('saved')
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <ShowcaseDialog v-if="!locked" class="catalog" title="编排目录" :busy="busy" @close="emit('close')">
    <h2>{{ item.name }}</h2>
    <p class="hint">用箭头调整顺序。已撤回和项目隐藏的文章保留位置，访客阅读时自动跳过。</p>
    <ol aria-label="目录篇目">
      <li v-for="(post, index) in chapters" :key="post.id" :class="{ moving: dragging === index }"
        @dragover.prevent @drop.prevent="move(dragging, index)">
        <span class="grip" :draggable="!busy" title="拖动排序" @dragstart="dragging = index" @dragend="dragging = undefined">
          <GripVertical :size="16" />
        </span>
        <span class="index numerals">{{ String(index + 1).padStart(2, '0') }}</span>
        <div class="title">{{ post.title }} <small v-if="privateReason(post)">{{ privateReason(post) }}</small></div>
        <button :disabled="busy || !index" :aria-label="'上移 ' + post.title" title="上移" @click="move(index, index - 1)"><ChevronUp :size="18" /></button>
        <button :disabled="busy || index === chapters.length - 1" :aria-label="'下移 ' + post.title" title="下移" @click="move(index, index + 1)"><ChevronDown :size="18" /></button>
        <button class="detach" :disabled="busy" :aria-label="'移出 ' + post.title" title="移出专栏" @click="chapters.splice(index, 1)"><Minus :size="17" /></button>
      </li>
    </ol>
    <p v-if="!chapters.length" class="hint">目录里还没有文章。</p>
    <details :open="adding" @toggle="adding = ($event.target as HTMLDetailsElement).open">
      <summary>添加已有文章</summary>
      <div class="field"><input v-model="query" maxlength="120" type="search" aria-label="搜索可加入的文章" placeholder="搜索未加入其他专栏的文章"></div>
      <div class="choices">
        <button v-for="post in available" :key="post.id" :disabled="busy" :aria-label="'加入 ' + post.title"
          @click="chapters.push(post)">
          <span class="title">{{ post.title }} <small v-if="privateReason(post)">{{ privateReason(post) }}</small></span>
          <Plus :size="17" />
        </button>
        <p v-if="status === 'pending' || keyword !== query.trim()" class="hint" role="status">正在加载…</p>
        <button v-else-if="status === 'error'" class="text-link" @click="refresh()">加载失败，点击重试</button>
        <button v-else-if="data?.more" class="text-link" @click="more">加载更多文章</button>
        <p v-else-if="!available.length" class="hint">{{ query ? '没有匹配的文章。' : '暂无可添加的文章。草稿可在编辑器选择专栏，发布后加入。' }}</p>
      </div>
    </details>
    <footer>
      <p v-if="error" role="alert" class="error-text">{{ error }}</p>
      <span>移出专栏会保留文章</span>
      <button class="secondary" :disabled="busy" @click="emit('close')">取消</button>
      <button class="primary" :disabled="busy || !dirty" @click="save">保存目录</button>
    </footer>
  </ShowcaseDialog>
</template>

<style scoped>
.catalog { scroll-padding-bottom: 90px; }
h2 { font-size: 18px; font-weight: 550; }
.hint, footer span, .index, .grip { font-size: 13px; color: var(--muted); }
.hint { margin: 9px 0 14px; }
ol { padding: 0; list-style: none; }
li, li button, .grip, .choices button, footer { display: flex; align-items: center; }
li { padding-block: 7px; border-block-start: 1px solid var(--hairline); }
li:last-child { border-bottom: 1px solid var(--hairline); }
.moving { opacity: .45; }
.grip { padding: 10px 5px 10px 0; cursor: grab; }
.title { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 14px; margin: 0 8px; text-align: left; }
small { font-size: 12px; color: #935114; white-space: nowrap; }
li button { width: 36px; min-height: 38px; justify-content: center; border-radius: 6px; }
li button:hover:not(:disabled), .choices button:hover { background: var(--pale); }
li .detach:hover { color: #b73026; }
details { margin: 12px 0 20px; }
summary { cursor: pointer; padding-block: 10px; font-size: 14px; color: var(--accent); }
.choices { max-height: 188px; overflow-y: auto; overscroll-behavior: contain; margin-top: 6px; }
.choices button { width: 100%; padding: 9px 10px 9px 0; min-height: 42px; border-radius: 6px; }
.choices button:focus-visible { outline-offset: -2px; }
footer { position: sticky; bottom: -24px; background: var(--panel, #fafcff); padding: 15px 0 20px; margin-bottom: -20px; gap: 9px; flex-wrap: wrap; justify-content: flex-end; border-top: 1px solid var(--line); }
footer span { margin-right: auto; }
.error-text { width: 100%; }
@media (max-width: 500px) {
  .catalog { scroll-padding-bottom: 120px; }
  .grip { display: none; }
  .title { margin-inline: 6px; }
  footer { bottom: -19px; padding-bottom: 17px; margin-bottom: -17px; }
  footer span { flex-basis: 100%; }
}
</style>
