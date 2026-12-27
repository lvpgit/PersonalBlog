<script setup lang="ts">
import { ChevronDown, ChevronUp, GripVertical, Minus, Plus, RotateCcw, Search } from '@lucide/vue'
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
const target = ref<number>()
const { managedById } = usePortfolio()
function privateReason(post: ManagedChapter) {
  return post.withdrawn ? '已撤回' : managedById(post.project)?.hidden ? '项目隐藏' : ''
}

const visible = computed(() => chapters.value.filter(post => !privateReason(post)).length)
const adding = ref(!source.length || window.matchMedia('(min-width: 821px)').matches)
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

function endDrag() {
  dragging.value = target.value = undefined
}
function move(from: number | undefined, to: number) {
  endDrag()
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
  <ShowcaseDialog v-if="!locked" class="desk-dialog catalog" title="编排目录" :busy="busy" @close="emit('close')">
    <div class="summary">
      <h2>{{ item.name }}</h2>
      <span>共 {{ chapters.length }} 篇 · 公开 {{ visible }} 篇</span>
    </div>
    <div class="columns">
      <section>
        <h3>目录顺序</h3>
        <p class="hint"><span>拖动或</span>用箭头排序。已撤回和项目隐藏的文章保留位置，访客阅读时自动跳过。</p>
        <ol aria-label="目录篇目">
          <li v-for="(post, index) in chapters" :key="post.id" :class="{ moving: dragging === index,
              before: dragging !== undefined && target === index && dragging > index,
              after: dragging !== undefined && target === index && dragging < index }"
            @dragover.prevent="target = index" @drop.prevent="move(dragging, index)">
            <span class="grip" :draggable="!busy" title="拖动排序" @dragstart="dragging = index" @dragend="endDrag">
              <GripVertical :size="16" />
            </span>
            <span class="index numerals">{{ String(index + 1).padStart(2, '0') }}</span>
            <div class="title">{{ post.title }} <small v-if="privateReason(post)">{{ privateReason(post) }}</small></div>
            <button :disabled="busy || !index" :aria-label="'上移 ' + post.title" title="上移" @click="move(index, index - 1)"><ChevronUp :size="18" /></button>
            <button :disabled="busy || index === chapters.length - 1" :aria-label="'下移 ' + post.title" title="下移" @click="move(index, index + 1)"><ChevronDown :size="18" /></button>
            <button class="detach" :disabled="busy" :aria-label="'移出 ' + post.title" title="移出专栏" @click="chapters.splice(index, 1)"><Minus :size="17" /></button>
          </li>
        </ol>
        <p v-if="!chapters.length" class="blank">目录里还没有文章。从已有文章中选择，或在编辑器中指定专栏后发布。</p>
      </section>
      <details :open="adding" @toggle="adding = ($event.target as HTMLDetailsElement).open">
        <summary>添加已有文章<ChevronDown :size="16" /></summary>
        <label class="find">
          <Search :size="15" />
          <input v-model="query" maxlength="120" type="search" aria-label="搜索可加入的文章" placeholder="搜索尚未加入专栏的文章">
        </label>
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
    </div>
    <footer>
      <p v-if="error" role="alert" class="error-text">{{ error }}</p>
      <button v-if="dirty" class="reset" :disabled="busy" @click="chapters = [...source]; error = ''"><RotateCcw :size="15" />撤销编排</button>
      <span v-else>移出专栏会保留文章</span>
      <button class="secondary" :disabled="busy" @click="emit('close')">取消</button>
      <button class="primary" :disabled="busy || !dirty" @click="save">保存目录</button>
    </footer>
  </ShowcaseDialog>
</template>

<style scoped>
dialog.catalog { width: min(990px, 100% - 32px); scroll-padding-bottom: 88px; }
.summary, li, li button, .grip, summary, .find, .choices button, .reset, footer { display: flex; align-items: center; }
.summary { gap: 5px 16px; flex-wrap: wrap; margin-bottom: 20px; }
h2 { font-size: 19px; font-weight: 600; overflow-wrap: anywhere; }
.summary span { font-size: 13px; font-variant-numeric: tabular-nums; color: var(--accent); }
.columns { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); gap: 26px; padding-bottom: 20px; }
h3, summary { font-size: 15px; font-weight: 600; line-height: 1.6; }
.hint, .blank, footer span, .index, .grip { font-size: 13px; color: var(--muted); }
.hint { margin: 8px 0 12px; }
.blank { padding: 28px 18px; background: var(--paper); border-radius: 9px; }
ol { padding: 0; list-style: none; max-height: 43dvh; overflow-y: auto; }
li { padding-block: 6px; border-top: 1px solid var(--hairline); }
li:hover { background: var(--paper); }
.moving { opacity: .45; }
.before { box-shadow: inset 0 2px var(--accent); }
.after { box-shadow: inset 0 -2px var(--accent); }
.grip { padding: 10px 6px 10px 0; cursor: grab; }
.title { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 14px; margin: 0 8px; text-align: left; }
small { display: inline-block; font-size: 12px; color: #935114; }
li button { width: 36px; min-height: 38px; justify-content: center; border-radius: 6px; color: var(--secondary); }
li button:hover:not(:disabled), .choices button:hover { background: var(--pale); color: var(--accent); }
li .detach:hover:not(:disabled) { color: #b73026; background: #fdf0ed; }
details { border-left: 1px solid var(--hairline); padding-left: 24px; }
summary { justify-content: space-between; cursor: pointer; color: var(--accent); }
summary::-webkit-details-marker { display: none; }
details[open] summary svg { transform: rotate(180deg); }
.find { margin: 12px 0 8px; gap: 7px; color: var(--muted); background: var(--paper); border-radius: 8px; padding: 0 11px; height: 38px; border: 1px solid var(--line); }
.find:focus-within { border-color: var(--accent); background: white; }
.find input { width: 0; flex: 1; font-size: 13px; color: var(--ink); background: transparent; padding: 0; outline: 0; border: 0; }
.choices { max-height: 43dvh; overflow-y: auto; }
.choices button { width: 100%; padding: 9px 10px 9px 0; min-height: 44px; border-radius: 7px; }
.choices svg { color: var(--accent); }
.choices button:focus-visible, li button:focus-visible { outline-offset: -2px; }
footer { position: sticky; bottom: -24px; background: var(--panel); padding: 15px 0 20px; margin-bottom: -20px; gap: 9px; flex-wrap: wrap; justify-content: flex-end; border-top: 1px solid var(--line); }
footer span, .reset { margin-right: auto; }
.reset { gap: 6px; color: var(--accent); min-height: 38px; font-size: 13px; }
.error-text { width: 100%; }
@media (max-width: 820px) {
  .columns { grid-template-columns: minmax(0, 1fr); gap: 8px; padding-bottom: 8px; }
  .summary { margin-bottom: 14px; }
  h2 { font-size: 17px; }
  h3, summary { font-size: 14px; }
  details { border: 0; padding: 0; }
  summary { padding: 12px 0; border-top: 1px solid var(--hairline); }
  .find { margin-top: 2px; }
  .find input { font-size: 16px; }
  .find input::placeholder { font-size: 13px; }
  .choices { max-height: 31dvh; }
}
@media (max-width: 700px) {
  footer { bottom: -19px; padding: 12px 0 16px; margin-bottom: -16px; }
}
@media (max-width: 500px) {
  dialog.catalog { width: 100%; max-height: 100dvh; height: 100dvh; border: 0; border-radius: 0; scroll-padding-bottom: 80px; }
  dialog.catalog[open] { display: flex; flex-direction: column; }
  .catalog > * { flex-shrink: 0; }
  .grip, .hint span, footer span { display: none; }
  .title { margin-inline: 6px; }
  footer { gap: 7px; margin-top: auto; }
  footer :is(.primary, .secondary) { min-height: 38px; padding: 7px 12px; }
}
</style>
