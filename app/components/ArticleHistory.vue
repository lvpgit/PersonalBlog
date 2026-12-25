<script setup lang="ts">
import { History, RotateCcw, X } from '@lucide/vue'
import type { Article, Entry, ManagedSeries, RevisionSummary } from '~/utils/notebook'

type Version = RevisionSummary & { label: string, time: string }
const props = defineProps<{ entry: Entry, series: ManagedSeries[], working: Article, dirty: boolean }>()
const emit = defineEmits<{ close: [], restored: [entry: Entry, message: string] }>()
const { send } = useStudio()
const initialVersion = Number(useRoute().query.version)
const { managedById, refreshPortfolio } = usePortfolio()
const path = 'admin/articles/' + props.working.id + '/versions'
const dialog = ref<HTMLDialogElement>()
const paper = ref<HTMLElement>()
const versions = shallowRef<Version[]>([])
const selected = shallowRef<Version>()
const loaded = ref(false)
const groups = computed(() => [
  { name: '发布记录', items: versions.value.filter(v => v.savedAt == null) },
  { name: '草稿记录', items: versions.value.filter(v => v.savedAt != null) },
].filter(group => group.items.length))
const current = computed(() => groups.value.find(group => selected.value && group.items.includes(selected.value)))
const comparing = ref(false)
const target = ref(0)
const articles = shallowRef<Record<number, Article>>({})
const failed = ref('')
const restoreError = ref('')
const confirming = ref(false)
const busy = ref(false)
const workingLabel = computed(() => props.dirty ? '编辑中的内容' : '当前草稿')
const hasWorking = computed(() => props.dirty || !!props.entry.draft)
const alternatives = computed(() => versions.value.filter(v => v.id !== selected.value?.id))
const post = computed(() => selected.value && articles.value[selected.value.id])
const deletedProject = computed(() => selected.value?.project && !managedById(selected.value.project))
const seriesName = (id?: string) => props.series.find(s => s.id === id)?.name
const deletedSeries = computed(() => selected.value?.seriesId && !seriesName(selected.value.seriesId))
const sides = computed(() => {
  const v = selected.value
  if (!comparing.value || !v || !post.value) return
  const other = versions.value.find(item => item.id === target.value)
  const content = other ? articles.value[other.id] : props.working
  if (!content) return
  const a = { post: post.value, label: v.label, project: v.projectName || '独立笔记', series: v.seriesName }
  const b = {
    post: content, label: other?.label || workingLabel.value,
    series: other ? other.seriesName : seriesName(content.seriesId),
    project: (other ? other.projectName : managedById(content.project)?.name) || '独立笔记',
  }
  return other && other.id < v.id ? { before: b, after: a } : { before: a, after: b }
})

function select(version: Version) {
  selected.value = version
  target.value = hasWorking.value ? 0 : alternatives.value[0]?.id ?? 0
}

async function loadHistory() {
  failed.value = ''
  loaded.value = false
  try {
    const [list] = await Promise.all([$fetch<RevisionSummary[]>('/api/' + path, { query: { includeDrafts: true } }), refreshPortfolio(true), refreshNuxtData('studio-series')])
    let drafts = list.filter(v => v.savedAt != null).length
    let releases = list.length - drafts
    versions.value = list.map(item => {
      const timestamp = item.savedAt ?? item.publishedAt
      const date = timestamp == null ? null : new Date(timestamp)
      return {
        ...item, label: item.savedAt != null ? '草稿 ' + drafts-- : '第 ' + releases-- + ' 版',
        time: date ? localDate(date).replaceAll('-', '.') + '  ' + date.toTimeString().slice(0, 8) : '升级前版本',
      }
    })
    selected.value = undefined
    if (versions.value[0]) select(versions.value.find(v => v.id === initialVersion) ?? versions.value[0])
    loaded.value = true
  } catch {
    failed.value = '无法读取历史版本，请检查登录状态后重试。'
  }
}

// 只保留正在查看的两份正文，切换版本时停止上次读取。
watch([selected, comparing, target], async ([version, compare, other], _, onCleanup) => {
  if (!version) return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  failed.value = ''
  paper.value?.scrollTo(0, 0)
  const ids = compare && other ? [version.id, other] : [version.id]
  try {
    const rows = await Promise.all(ids.map(async id => {
      const item = articles.value[id] ?? await $fetch<Article>('/api/' + path + '/' + id, { signal: controller.signal })
      return [id, item] as const
    }))
    if (!controller.signal.aborted) articles.value = Object.fromEntries(rows)
  } catch {
    if (!controller.signal.aborted) failed.value = '版本内容加载失败，请重试。'
  }
})

async function restore() {
  const version = selected.value!
  restoreError.value = ''
  busy.value = true
  try {
    const result = await send<Entry>(path + '/' + version.id + '/restore', {
      version: props.entry.changedAt, replaceDraft: !!props.entry.draft,
    }, 'POST')
    const detached = version.project && !result.draft?.project
    const removed = version.seriesId && !result.draft?.seriesId
    emit('restored', result, version.label + '已恢复为草稿' + (detached ? '，原项目已删除，现为独立笔记。' : '') + (removed ? ' 原专栏已删除。' : ''))
  } catch (error) {
    restoreError.value = saveMessage(error)
  } finally {
    busy.value = false
    confirming.value = false
  }
}

onMounted(() => {
  dialog.value!.showModal()
  loadHistory()
})
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" class="history-dialog" aria-labelledby="history-title" @cancel.prevent="!busy && emit('close')">
    <div class="history">
      <header>
        <History :size="22" />
        <h2 id="history-title">历史版本</h2>
        <span class="title">{{ working.title }}</span>
        <button class="primary" :disabled="!post || busy || !!failed" @click="confirming = true">
          <RotateCcw :size="16" />恢复为草稿
        </button>
        <button class="icon-button" aria-label="关闭历史版本" autofocus :disabled="busy" @click="emit('close')"><X :size="21" /></button>
      </header>
      <div v-if="failed" class="empty failure" role="alert">
        <p>{{ failed }}</p>
        <button class="secondary" @click="loadHistory">重新加载</button>
      </div>
      <template v-else-if="selected && current">
        <nav aria-label="版本列表">
          <div class="count">
            <button v-for="group in groups" :key="group.name" :aria-pressed="group === current"
              @click="select(group.items[0]!)">{{ group.name }} <span>{{ group.items.length }}</span></button>
          </div>
          <button v-for="(v, i) in current.items" :key="v.id" :aria-pressed="selected.id === v.id" @click="select(v)">
            <span class="number">{{ v.label }}<span v-if="i === 0">最新</span></span>
            <span class="name">{{ v.title }}</span>
            <span class="time">{{ v.time }}</span>
          </button>
        </nav>
        <div class="content">
          <select class="picker" aria-label="查看版本" :value="selected.id"
            @change="select(versions[($event.target as HTMLSelectElement).selectedIndex]!)">
            <optgroup v-for="group in groups" :key="group.name" :label="group.name">
              <option v-for="v in group.items" :key="v.id" :value="v.id">{{ v.label }} · {{ v.time }}</option>
            </optgroup>
          </select>
          <div class="bar">
            <div class="tabs" role="group" aria-label="历史版本视图">
              <button :aria-pressed="!comparing" @click="comparing = false">版本内容</button>
              <button :aria-pressed="comparing" :disabled="!hasWorking && !alternatives.length" @click="comparing = true">对比修改</button>
            </div>
            <label v-if="comparing">对比
              <select v-model="target" aria-label="对比版本">
                <option v-if="hasWorking" :value="0">{{ workingLabel }}</option>
                <option v-for="v in alternatives" :key="v.id" :value="v.id">{{ v.label }}</option>
              </select>
            </label>
            <small v-else-if="versions.length === 1 && !hasWorking">再次发布或编辑后可对比</small>
            <small v-else>{{ selected.label }}</small>
          </div>
          <p v-if="restoreError" role="alert" class="error-text">{{ restoreError }}</p>
          <div ref="paper" class="paper" tabindex="0" aria-label="历史稿正文">
            <p v-if="selected.savedAt != null" class="retention">最近 10 份旧稿仅自己可见，发布或放弃草稿时清除。</p>
            <p v-if="deletedProject" class="note">原项目「{{ selected.projectName }}」已删除，恢复后将作为独立草稿。</p>
            <p v-if="selected.seriesName" class="note">所属专栏 · {{ selected.seriesName }}{{ deletedSeries ? '（已删除，恢复后不加入专栏）' : '' }}</p>
            <RevisionDiff v-if="sides" v-bind="sides" />
            <div v-else-if="post && !comparing" class="reading">
              <ArticleBody :key="selected.id" :post="post" :project-name="selected.projectName" preview />
              <div v-if="post.tags.length" class="tags">
                <span v-for="tag in post.tags" :key="tag">#{{ tag }}</span>
              </div>
            </div>
            <p v-else role="status" class="empty">正在读取正文…</p>
          </div>
        </div>
      </template>
      <div v-else-if="loaded" class="empty failure" role="status">
        <p>还没有历史版本</p>
        <p class="retention">下次修改并保存后，可以在这里找回之前的草稿。</p>
      </div>
      <p v-else class="empty failure" role="status">正在读取历史版本…</p>
    </div>
    <ConfirmAction v-if="confirming && selected" action="恢复为草稿" :name="selected.label + ' · ' + selected.title"
      :busy="busy" :danger="hasWorking" @cancel="confirming = false" @confirm="restore">
      <strong v-if="hasWorking">{{ dirty ? '编辑器中的未保存内容' : '现有草稿' }}{{ dirty && entry.draft ? '和现有草稿' : '' }}将被替换。</strong>
      <template v-if="entry.draft">已保存的草稿会保留在草稿记录里。</template>
      <template v-if="entry.draft?.scheduledAt">恢复的内容如有变化，定时发布将取消。</template>
      <template v-if="deletedProject">原项目已删除，将恢复为独立草稿。</template>
      <template v-if="deletedSeries">原专栏已删除，恢复后不加入专栏。</template>
      恢复不会更改发布稿或公开状态。确认内容后可在编辑器中发布。
    </ConfirmAction>
  </dialog>
</template>

<style scoped>
.history-dialog {
  --gap: clamp(20px, 3.2vw, 46px);
  width: min(1140px, 94vw); height: min(850px, 90dvh);
  max-width: none; max-height: none; padding: 0; border: 0; border-radius: 18px;
  box-shadow: 0 28px 110px #10295136; color: var(--ink); background: white;
}
.history-dialog::backdrop { background: #142a4947; backdrop-filter: blur(6px); }
.history { height: 100%; display: grid; grid-template: auto minmax(0, 1fr) / clamp(242px, 22vw, 287px) minmax(0, 1fr); }
header, .count, .number, .bar, label, .tags { display: flex; align-items: center; }
header { grid-column: 1 / -1; gap: 12px; padding: 15px 18px 15px 26px; border-bottom: 1px solid var(--line); }
header > svg { color: var(--accent); }
h2 { flex: none; font: 600 23px/1.4 var(--serif); }
.title { font-size: 14px; color: var(--muted); margin-left: 10px; border-left: 1px solid var(--line); padding-left: 20px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.primary { margin-left: auto; flex: none; }
.icon-button { flex: none; }
.failure { grid-column: 1 / -1; align-self: center; }
nav { background: #f7f9fd; border-right: 1px solid var(--line); overflow: auto; padding: 0 13px 16px; }
.count { position: sticky; top: 0; padding-block: 12px; background: #f7f9fd; gap: 4px; font-size: 14px; color: var(--secondary); }
.count button { flex: 1; padding: 8px 0; border-bottom: 2px solid transparent; }
.count button[aria-pressed=true] { color: var(--accent); border-color: currentColor; font-weight: 550; }
.count span { margin-left: 4px; font-size: 13px; font-weight: 400; }
.retention { margin: 0 0 20px; font-size: 13px; color: var(--muted); }
.empty .retention { margin: 8px 20px 0; }
nav > button { display: grid; gap: 4px; width: 100%; text-align: left; border-radius: 10px; padding: 13px 14px; }
nav > button + button { margin-top: 5px; }
nav > button:hover { background: #eef3fa; }
nav > button[aria-pressed=true] { background: #e8efff; color: #1643b0; }
.number { font-size: 13px; font-weight: 550; gap: 12px; }
.number span { color: var(--accent); font-weight: 400; font-size: 12px; }
.name { font-size: 15px; line-height: 1.55; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.time { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; white-space: pre; }
.content { min-height: 0; display: flex; flex-direction: column; }
.bar { justify-content: space-between; gap: 8px; margin: 0 var(--gap); border-bottom: 1px solid var(--line); flex: none; }
.tabs button { padding-block: 17px; }
small, label, .tags { font-size: 13px; color: var(--muted); }
label { gap: 10px; }
select { font-size: 14px; background: white; color: var(--ink); padding: 6px 9px; border: 1px solid var(--line); border-radius: 7px; max-width: 100%; }
.picker { display: none; }
.paper { overflow: auto; padding: 30px var(--gap) 48px; overscroll-behavior: contain; }
.paper:focus-visible { outline-offset: -3px; }
.reading { max-width: var(--reading-width); margin-inline: auto; }
.reading :deep(h1) { font-size: clamp(24px, 2.6vw, 34px); }
.reading :deep(.prose) { font-size: 16px; }
.tags { flex-wrap: wrap; gap: 4px 16px; margin-top: 30px; overflow-wrap: anywhere; }
.note, .error-text { font-size: 14px; }
.note { margin-bottom: 20px; color: #895018; }
.error-text { margin: 12px var(--gap) 0; }
@media (max-width: 820px) {
  .history-dialog { width: 100%; height: 100dvh; border-radius: 0; --gap: 20px; }
  .history { grid-template-columns: minmax(0,1fr); }
  header { padding: 12px 12px 12px var(--gap); gap: 9px; }
  h2 { font-size: 21px; }
  nav, .title { display: none; }
  .picker { display: block; margin: 15px var(--gap) 0; min-height: 38px; }
  .paper { padding-block: 23px 42px; }
  .bar { flex-wrap: wrap; }
  .tabs { gap: 18px; }
  .tabs button { padding-block: 14px; font-size: 14px; }
  label { font-size: 0; gap: 0; }
  label select { font-size: 13px; max-width: 140px; }
  .primary { padding: 8px 12px; min-height: 38px; }
}
@media (max-width: 420px) {
  .history-dialog { --gap: 15px; }
  .primary svg, header > svg, small { display: none; }
  .tabs { gap: 12px; }
  .icon-button { width: 32px; }
  .reading :deep(.prose) { font-size: 15px; }
}
</style>
