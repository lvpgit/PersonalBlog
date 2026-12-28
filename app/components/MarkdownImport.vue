<script setup lang="ts">
import { FileArchive, FileText, FileUp } from '@lucide/vue'
import { hasLocalImages, imageDestinations, replaceImageDestinations } from '~/utils/markdown'
import { matchImages, readMarkdownArchive } from '~/utils/markdownArchive'
import { readMarkdownFile, type MarkdownNote } from '~/utils/markdownFile'
import type { ImageUpload } from '~/utils/imageLibrary'
import type { Entry, ManagedSeries } from '~/utils/notebook'

interface Item extends ReturnType<typeof matchImages> {
  path: string
  note: MarkdownNote
  selected: boolean
  id: string
}

const props = defineProps<{ draftId?: string, project?: string, series: ManagedSeries[], seriesId?: string }>()
const emit = defineEmits<{ close: [], created: [entry: Entry, count: number] }>()
const { send, uploadFile, imageNotice } = useStudio()
const { $notify } = useNuxtApp()
const { managed: projects } = usePortfolio()
const project = ref(props.project ?? '')
const seriesId = ref(props.seriesId ?? '')
const picker = ref<HTMLInputElement>()
const filename = ref('')
const dragging = ref(false)
const reading = ref(false)
const progress = ref('')
const error = ref('')
const skipped = ref<string[]>([])
const items = ref<Item[]>([])
const current = ref(0)
const keepMissing = ref(false)
const completed = ref(0)
const uploaded = new Map<string, ImageUpload>()
let first: Entry | undefined

const archive = computed(() => /\.zip$/i.test(filename.value))
const batch = computed(() => items.value.length > 1)
const active = computed(() => items.value[current.value])
const note = computed(() => active.value?.note)
const selected = computed(() => items.value.filter(item => item.selected))
// 只在所选文章中去重，未选文章的同图文件名也不会传进图库。
const files = computed(() => new Map(selected.value.flatMap(item =>
  item.images.map(({ key, file }) => [key, file] as const))))
const missing = computed(() => selected.value.reduce((sum, item) => sum + item.missing.length, 0))
const saving = computed(() => !!progress.value)
const locked = computed(() => saving.value || completed.value > 0)
const validTitle = (item: Item) => !!item.note.title.trim() && item.note.title.length <= 120
const ready = computed(() => selected.value.length && selected.value.every(validTitle) && (!missing.value || keepMissing.value))
const localImages = computed(() => !archive.value && note.value && hasLocalImages(note.value.body))
const stats = computed(() => {
  const body = note.value?.body ?? ''
  return body.replace(/\s/g, '').length + ' 字符 · 约 ' + readMinutes(body) + ' 分钟'
})

watch(selected, () => { keepMissing.value = false })

function toggleAll() {
  const select = selected.value.length !== items.value.length
  for (const item of items.value) item.selected = select
}

async function choose(files?: FileList | null) {
  dragging.value = false
  if (!files?.length || reading.value || locked.value) return
  const [file, ...others] = Array.from(files)
  picker.value!.value = ''
  items.value = []
  skipped.value = []
  current.value = 0
  error.value = ''
  uploaded.clear()
  if (!file || others.length) {
    error.value = '每次请选择一个 Markdown 文件或一个 ZIP。'
    return
  }
  filename.value = file.name
  reading.value = true
  try {
    const source = archive.value ? await readMarkdownArchive(file) : { notes: [{ path: file.name, file }], images: undefined }
    const rows: Item[] = []
    for (const { path, file: input } of source.notes) {
      try {
        const note = await readMarkdownFile(input)
        const media = source.images ? matchImages(path, imageDestinations(note.body), source.images) : { images: [], missing: [] }
        rows.push({ path, note, ...media, id: crypto.randomUUID(), selected: true })
      } catch (e) {
        if (source.notes.length === 1) throw e
        skipped.value.push(path + ' · ' + (e as Error).message)
      }
    }
    if (!rows.length) throw new Error('没有可导入的文章，请检查文件内容。')
    items.value = rows
  } catch (e) {
    error.value = e instanceof Error ? e.message : '文件读取失败，请重新选择。'
  } finally {
    reading.value = false
  }
}

async function create() {
  if (!ready.value || saving.value) return
  const before = completed.value
  let target = ''
  error.value = ''
  try {
    let index = 0
    for (const [key, file] of files.value) {
      index++
      if (uploaded.has(key)) continue
      target = file.name
      progress.value = `上传配图 ${index} / ${files.value.size}`
      uploaded.set(key, await uploadFile(file))
    }
    // 用同一批稿件的固定编号重试，跳过已写入的草稿。
    for (let i = before; i < selected.value.length; i++) {
      const item = selected.value[i]!
      target = item.path
      progress.value = `创建草稿 ${i + 1} / ${selected.value.length}`
      const body = replaceImageDestinations(item.note.body, item.images.map(({ start, end, key }) => ({
        start, end, src: uploaded.get(key)!.url,
      })))
      const article = {
        ...item.note, body, title: item.note.title.trim(), id: i === 0 && props.draftId ? props.draftId : item.id,
        project: project.value || undefined, seriesId: seriesId.value || undefined,
      }
      const entry = await send<Entry>('admin/articles', { article, publish: false })
      first ??= entry
      completed.value++
    }
    imageNotice.value = reuseMessage(...Array.from(files.value.keys(), key => uploaded.get(key)!))
    emit('created', first!, completed.value)
  } catch (e) {
    error.value = (archive.value ? target + ' · ' : '') + saveMessage(e)
    if (completed.value > before) refreshNuxtData('studio-articles')
  } finally {
    if (completed.value > before) $notify('draft')
    progress.value = ''
  }
}
</script>

<template>
  <ShowcaseDialog title="导入 Markdown" class="desk-dialog" :class="{ 'import-batch': batch, 'import-archive': archive && !!note }" :busy="saving" @close="emit('close')">
    <form @submit.prevent="create" @dragover.prevent @drop.prevent>
      <input ref="picker" type="file" accept=".md,.markdown,.zip" aria-label="选择 Markdown 文件" hidden @change="choose(picker?.files)">
      <button v-if="!note" type="button" class="drop" :class="{ dragging }" :disabled="reading"
        @click="picker?.click()" @dragover="dragging = true" @dragleave="dragging = false"
        @drop="choose($event.dataTransfer?.files)">
        <FileUp :size="32" :stroke-width="1.5" />
        <strong>{{ reading ? '正在读取…' : '选择本地文件' }}</strong>
        <span><span class="drag-hint">或拖到这里 · </span>.md / .markdown / .zip</span>
      </button>
      <template v-else-if="active">
        <div class="file">
          <FileArchive v-if="archive" :size="19" /><FileText v-else :size="18" />
          <span :title="filename">{{ filename }}</span>
          <button type="button" :disabled="locked" @click="picker?.click()">换个文件</button>
        </div>
        <div v-if="archive" class="summary" aria-live="polite">
          <label v-if="batch"><input type="checkbox" :checked="selected.length === items.length"
            :indeterminate="!!selected.length && selected.length < items.length" :disabled="locked" @change="toggleAll">全选</label>
          <span>{{ batch ? '已选 ' + selected.length + ' / ' + items.length + ' 篇' : '1 篇文章' }}</span>
          <span>{{ files.size }} 张配图</span>
          <span v-if="missing" class="warning">{{ missing }} 处缺图</span>
        </div>
        <div class="review">
          <div v-if="batch" class="choices" role="group" aria-label="选择文章">
            <div v-for="(item, index) in items" :key="item.path" class="choice" :class="{ current: index === current }">
              <input v-model="item.selected" type="checkbox" :aria-label="'选择 ' + item.path" :disabled="locked">
              <button type="button" :aria-pressed="index === current" :title="item.path" @click="current = index">
                <strong>{{ item.note.title || '未命名' }}</strong>
                <small>
                  <span>{{ item.path }}</span>
                  <span v-if="!validTitle(item)" class="warning">检查标题</span>
                  <span v-else-if="item.missing.length" class="warning">缺图 {{ item.missing.length }}</span>
                </small>
              </button>
            </div>
          </div>
          <div :key="active.path" class="detail">
            <label class="field">文章标题
              <input v-model="note.title" maxlength="120" :required="active.selected" :disabled="locked">
            </label>
            <p v-if="note.title.length > 120" class="error-text">请将标题缩短至 120 个字符以内。</p>
            <div v-if="note.summary || note.tags.length" class="details">
              <p v-if="note.summary">{{ note.summary }}</p>
              <div v-if="note.tags.length" class="tags"><span v-for="tag in note.tags" :key="tag">#{{ tag }}</span></div>
            </div>
            <div class="excerpt">
              <div>正文预览 <span>{{ stats }}</span></div>
              <pre aria-label="正文预览" tabindex="0">{{ note.body.slice(0, 1200) || '暂无正文' }}{{ note.body.length > 1200 ? '…' : '' }}</pre>
            </div>
            <p v-if="localImages" class="warning">检测到本机图片路径。导入只保留链接，请在发布前上传图片并替换路径。</p>
            <div v-if="active.missing.length" class="missing warning">
              <p>未匹配到配图，请检查相对路径和图片格式。</p>
              <p v-for="link in active.missing" :key="link.start">第 {{ link.line }} 行 · {{ link.src }}</p>
            </div>
          </div>
        </div>
        <div v-if="projects.length || series.length" class="groups">
          <label v-if="projects.length" class="field">所属项目（选填）
            <select v-model="project" :disabled="locked">
              <option value="">不关联项目（技术笔记）</option>
              <option v-for="item in projects" :key="item.id" :value="item.id">{{ item.name }}{{ item.hidden ? '（已隐藏）' : '' }}</option>
            </select>
          </label>
          <label v-if="series.length" class="field">所属专栏（选填）
            <select v-model="seriesId" :disabled="locked">
              <option value="">不加入专栏</option>
              <option v-for="item in series" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
          </label>
        </div>
      </template>
      <details v-if="skipped.length" class="warning">
        <summary>已跳过 {{ skipped.length }} 篇无法读取的文章</summary>
        <p v-for="issue in skipped" :key="issue">{{ issue }}</p>
      </details>
      <p v-if="!note" class="hint">支持 UTF-8 编码的 Markdown，单篇最大 4 MB。ZIP 最大 200 MB，可包含多篇文章和 JPG、PNG、GIF 配图，单张最大 5 MB。</p>
      <div class="actions">
        <p v-if="error" role="alert" class="error-text">{{ error }}</p>
        <p v-if="progress" role="status">{{ progress }}</p>
        <p v-else-if="completed">已创建 {{ completed }} 篇草稿，重试只处理剩余文章。</p>
        <label v-else-if="missing" class="keep warning">
          <input v-model="keepMissing" type="checkbox">保留 {{ missing }} 处缺图的原链接，稍后补图
        </label>
        <p v-else>仅创建草稿，不会发布或覆盖同名文章。</p>
        <button v-if="note" type="button" class="secondary" :disabled="saving" @click="emit('close')">{{ completed ? '关闭' : '取消' }}</button>
        <button v-if="note" class="primary" :disabled="saving || !ready">
          {{ saving ? '正在导入…' : completed ? '继续导入' : batch ? '创建 ' + selected.length + ' 篇草稿' : '创建草稿' }}
        </button>
      </div>
    </form>
  </ShowcaseDialog>
</template>

<style scoped>
.import-batch { width: min(926px, 100% - 30px); }
form, .detail, .review, .groups { display: grid; grid-template-columns: minmax(0, 1fr); gap: 15px; }
.review, .detail { align-content: start; }
.import-batch .review { grid-template-columns: minmax(240px, 34%) minmax(0, 1fr); gap: 24px; }
.groups { grid-template-columns: repeat(auto-fit, minmax(min(204px, 100%), 1fr)); }
.groups .field, .field select, .detail .field { min-width: 0; }
form { overflow-wrap: anywhere; }
.drop { display: grid; justify-items: center; align-content: center; gap: 6px; min-height: 208px; padding: 16px; border: 1px dashed #a8c3cc; border-radius: 12px; background: var(--paper); color: var(--accent); }
.drop > * { pointer-events: none; }
.drop:hover, .drop.dragging { border-color: var(--accent); background: var(--pale); }
.drop strong { font: 600 21px/1.6 var(--serif); color: var(--ink); margin-top: 5px; }
.drop span, .hint, .actions p:not(.error-text), .excerpt span { color: var(--muted); font-size: 13px; }
.file, .actions, .excerpt div, .tags { display: flex; align-items: center; gap: 9px; }
.file, .tags { color: var(--accent); font-size: 14px; }
.summary, .summary label, .choice, .keep, .choice small { display: flex; align-items: center; gap: 9px; }
.summary { gap: 5px 16px; flex-wrap: wrap; font-size: 14px; color: var(--secondary); font-variant-numeric: tabular-nums; }
.summary label, input[type="checkbox"] { cursor: pointer; }
input[type="checkbox"] { flex: none; width: 16px; height: 16px; margin: 0; accent-color: var(--accent); }
.choices, .missing { max-height: 312px; overflow: auto; overscroll-behavior: contain; }
.choices { border: 1px solid var(--line); border-radius: 10px; align-self: start; }
.choice { gap: 12px; padding-inline: 13px; }
.choice + .choice { border-top: 1px solid var(--hairline); }
.choice:hover, .current { background: var(--pale); }
.current strong { color: var(--accent); }
.choice button { flex: 1; min-width: 0; text-align: left; padding-block: 11px; outline-offset: -2px; }
.choice strong { display: block; font-size: 14px; font-weight: 550; }
.choice small { margin-top: 2px; color: var(--muted); font-size: 12px; }
.choice small .warning { flex: none; font-size: inherit; margin-left: auto; }
.file span, .choice strong, .choice small span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.file button { margin-left: auto; padding: 6px 0 6px 8px; flex-shrink: 0; font-size: 13px; }
.tags { flex-wrap: wrap; gap: 0 14px; overflow-wrap: anywhere; }
.details, .excerpt { color: var(--secondary); font-size: 14px; }
.details p + .tags { margin-top: 5px; }
.excerpt div { justify-content: space-between; flex-wrap: wrap; gap: 0 8px; }
pre:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
pre { margin: 6px 0 0; padding: 0 15px; border-block: 12px solid transparent; max-height: calc(5lh + 24px); overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font: 14px/1.72 var(--mono); background: var(--paper); border-radius: 9px; tab-size: 4; }
.missing { max-height: 96px; }
details summary { cursor: pointer; }
.warning { color: #895018; font-size: 13px; }
.actions { flex-wrap: wrap; justify-content: flex-end; padding-top: 15px; border-top: 1px solid var(--hairline); }
.actions p, .keep { margin-right: auto; }
.actions .error-text { width: 100%; max-height: 4.5em; overflow-y: auto; }
@media (min-height: 560px) {
  .import-archive { scroll-padding-bottom: 125px; }
  .import-archive .actions { position: sticky; bottom: -24px; padding-block: 14px 20px; margin-bottom: -20px; background: var(--panel); }
}
@media (max-width: 700px) and (min-height: 560px) {
  .import-archive .actions { bottom: -19px; padding-block: 11px 16px; margin-bottom: -16px; }
}
.actions p[role="status"] { color: var(--accent); }
@media (max-width: 740px) {
  .import-batch .review { grid-template-columns: minmax(0, 1fr); gap: 15px; }
  .choices { max-height: 172px; }
}
@media (max-width: 540px) {
  form, .detail, .groups { gap: 12px; }
  .summary { font-size: 13px; gap: 4px 12px; }
  .drop { min-height: 170px; }
  .actions p, .keep { width: 100%; }
}
@media (pointer: coarse) { .drag-hint { display: none; } }
</style>
