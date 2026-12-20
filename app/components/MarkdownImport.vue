<script setup lang="ts">
import { FileText, FileUp } from '@lucide/vue'
import { hasLocalImages } from '~/utils/markdown'
import { readMarkdownFile, type MarkdownNote } from '~/utils/markdownFile'
import type { Entry, ManagedSeries } from '~/utils/notebook'

const props = defineProps<{ draftId?: string, project?: string, series: ManagedSeries[], seriesId?: string }>()
const emit = defineEmits<{ close: [], created: [entry: Entry] }>()
const { send } = useStudio()
const { $notify } = useNuxtApp()
const { managed: projects } = usePortfolio()
const id = props.draftId ?? crypto.randomUUID()
const project = ref(props.project ?? '')
const seriesId = ref(props.seriesId ?? '')
const picker = ref<HTMLInputElement>()
const note = ref<MarkdownNote>()
const filename = ref('')
const dragging = ref(false)
const reading = ref(false)
const saving = ref(false)
const error = ref('')
const localImages = computed(() => note.value && hasLocalImages(note.value.body))
const stats = computed(() => {
  const body = note.value?.body ?? ''
  return body.replace(/\s/g, '').length + ' 字符 · 约 ' + readMinutes(body) + ' 分钟'
})

async function choose(files?: FileList | null) {
  dragging.value = false
  if (!files?.length || reading.value || saving.value) return
  note.value = undefined
  error.value = ''
  if (files.length > 1) {
    error.value = '每次只能导入一个 Markdown 文件。'
    return
  }
  const file = files[0]!
  picker.value!.value = ''
  reading.value = true
  try {
    note.value = await readMarkdownFile(file)
    filename.value = file.name
  } catch (e) {
    error.value = e instanceof Error ? e.message : '文件读取失败，请重新选择。'
  } finally {
    reading.value = false
  }
}

async function create() {
  if (!note.value || !note.value.title.trim() || saving.value) return
  saving.value = true
  error.value = ''
  try {
    const article = { ...note.value, id, title: note.value.title.trim(), project: project.value || undefined, seriesId: seriesId.value || undefined }
    const entry = await send<Entry>('admin/articles', { article, publish: false })
    $notify('draft')
    emit('created', entry)
  } catch (e) {
    error.value = saveMessage(e)
    saving.value = false
  }
}
</script>

<template>
  <ShowcaseDialog title="导入 Markdown" :busy="saving" @close="emit('close')">
    <form @submit.prevent="create" @dragover.prevent @drop.prevent>
      <input ref="picker" type="file" accept=".md,.markdown" aria-label="选择 Markdown 文件" hidden @change="choose(picker?.files)">
      <button v-if="!note" type="button" class="drop" :class="{ dragging }" :disabled="reading"
        @click="picker?.click()" @dragover="dragging = true" @dragleave="dragging = false"
        @drop="choose($event.dataTransfer?.files)">
        <FileUp :size="32" :stroke-width="1.5" />
        <strong>{{ reading ? '正在读取…' : '选择本地文件' }}</strong>
        <span><span class="drag-hint">或拖到这里 · </span>.md / .markdown · UTF-8 · 最大 4 MB</span>
      </button>
      <template v-else>
        <div class="file">
          <FileText :size="18" /><span :title="filename">{{ filename }}</span>
          <button type="button" :disabled="saving" @click="picker?.click()">换个文件</button>
        </div>
        <label class="field">文章标题
          <input v-model="note.title" maxlength="120" required :disabled="saving">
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
        <label v-if="projects.length" class="field">所属项目（选填）
          <select v-model="project" :disabled="saving">
            <option value="">不关联项目（技术笔记）</option>
            <option v-for="item in projects" :key="item.id" :value="item.id">{{ item.name }}{{ item.hidden ? '（已隐藏）' : '' }}</option>
          </select>
        </label>
        <label v-if="series.length" class="field">所属专栏（选填）
          <select v-model="seriesId" :disabled="saving">
            <option value="">不加入专栏</option>
            <option v-for="item in series" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
      </template>
      <p v-if="error" role="alert" class="error-text">{{ error }}</p>
      <p v-if="!note" class="hint">可读取开头的一级标题，或 YAML 中的标题、摘要和标签。图片保留原链接。</p>
      <div class="actions">
        <p>仅创建草稿，不会发布或覆盖同名文章。</p>
        <button v-if="note" type="button" class="secondary" :disabled="saving" @click="emit('close')">取消</button>
        <button v-if="note" class="primary" :disabled="saving || reading || !note.title.trim() || note.title.length > 120">
          {{ saving ? '正在创建…' : '创建草稿' }}
        </button>
      </div>
    </form>
  </ShowcaseDialog>
</template>

<style scoped>
form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 15px; }
.drop { display: grid; justify-items: center; align-content: center; gap: 6px; min-height: 208px; padding: 16px; border: 1px dashed #a5bbdf; border-radius: 12px; background: #f1f6ff; color: var(--accent); }
.drop > * { pointer-events: none; }
.drop:hover, .drop.dragging { border-color: var(--accent); background: var(--pale); }
.drop strong { font: 600 21px/1.6 var(--serif); color: var(--ink); margin-top: 5px; }
.drop span, .hint, .actions p, .excerpt span { color: var(--muted); font-size: 13px; }
.file, .actions, .excerpt div, .tags { display: flex; align-items: center; gap: 9px; }
.file, .tags { color: var(--accent); font-size: 14px; }
.file span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.file button { margin-left: auto; padding: 6px 0 6px 8px; flex-shrink: 0; font-size: 13px; }
.tags { flex-wrap: wrap; gap: 0 14px; overflow-wrap: anywhere; }
.details, .excerpt { color: var(--secondary); font-size: 14px; }
.details p + .tags { margin-top: 5px; }
.excerpt div { justify-content: space-between; flex-wrap: wrap; gap: 0 8px; }
pre:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
pre { margin: 6px 0 0; padding: 0 15px; border-block: 12px solid transparent; max-height: calc(5lh + 24px); overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font: 14px/1.72 var(--mono); background: #edf3fc; border-radius: 9px; tab-size: 4; }
.warning { color: #895018; font-size: 13px; }
.actions { flex-wrap: wrap; justify-content: flex-end; padding-top: 15px; border-top: 1px solid var(--hairline); }
.actions p { margin-right: auto; }
@media (max-width: 540px) {
  form { gap: 12px; }
  .drop { min-height: 170px; }
  .actions p { width: 100%; }
}
@media (pointer: coarse) { .drag-hint { display: none; } }
</style>
