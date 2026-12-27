<script setup lang="ts">
import { Download, FileArchive, FileText } from '@lucide/vue'
import { archiveImages } from '~/utils/markdown'
import { downloadArchive, downloadMarkdown, type MarkdownSelection } from '~/utils/markdownFile'

const props = defineProps<MarkdownSelection>()
const emit = defineEmits<{ close: [], downloaded: [] }>()
const { origin } = publicSite(useRuntimeConfig().public, location.origin)
const sources = new Map<string, string>()
const packed = props.notes.map(({ note, label }) => {
  const body = archiveImages(note.body, location.origin, origin, (file, line) => {
    const title = props.batch ? '《' + note.title + '》' : ''
    if (!sources.has(file)) sources.set(file, title + '第 ' + line + ' 行')
  })
  return { label, note: { ...note, body } }
})
const controller = new AbortController()
const progress = ref('')
const error = ref('')

async function save(includeImages: boolean) {
  progress.value = '正在打包'
  error.value = ''
  let source = ''
  try {
    if (!includeImages && !props.batch) downloadMarkdown(props.notes[0]!.note)
    else {
      const selection = includeImages ? { notes: packed, batch: props.batch } : props
      const names = includeImages ? [...sources.keys()] : []
      await downloadArchive(selection, names, controller.signal, (name, done) => {
        source = sources.get(name)!
        progress.value = `已读取 ${done} / ${names.length} 张图片`
      })
    }
    emit('downloaded')
    emit('close')
  } catch {
    error.value = source
      ? `图片打包未完成。请检查${source}的图片后重试，或选择「仅 Markdown」。`
      : '打包未完成，请重试。'
  } finally {
    progress.value = ''
  }
}

onMounted(() => {
  if (!sources.size) save(false)
})
onBeforeUnmount(() => controller.abort())
</script>

<template>
  <ShowcaseDialog v-if="sources.size || error" class="desk-dialog export" title="导出文章" @close="emit('close')">
    <p v-if="batch" class="source">已选 {{ notes.length }} 篇文章，按列表所示版本导出</p>
    <p v-else class="source"><span>{{ notes[0]!.label }}</span>{{ notes[0]!.note.title || '未命名' }}</p>
    <div class="formats">
      <button v-if="sources.size" type="button" :disabled="!!progress" @click="save(true)">
        <FileArchive :size="21" />
        <span><strong>Markdown + 图片</strong><small>ZIP · 含 {{ sources.size }} 张站内原图，可离线阅读</small></span>
        <Download :size="17" />
      </button>
      <button type="button" :disabled="!!progress" @click="save(false)">
        <FileText :size="21" />
        <span><strong>仅 Markdown</strong><small>{{ batch ? 'ZIP · ' + notes.length + ' 个 .md 文件' : '单个 .md 文件' }}，保留原链接</small></span>
        <Download :size="17" />
      </button>
    </div>
    <p v-if="progress" role="status">{{ progress }}，关闭可取消。</p>
    <p v-else-if="error" class="error-text" role="alert">{{ error }}</p>
    <p v-else>请保留 <code>images</code> 目录。外站和本机图片沿用原链接。</p>
  </ShowcaseDialog>
</template>

<style scoped>
.export { width: min(496px, 100% - 30px); }
p, small { font-size: 13px; line-height: 1.65; overflow-wrap: anywhere; text-wrap: pretty; }
p:not(.error-text), small { color: var(--muted); }
p[role="status"] { color: var(--accent); font-variant-numeric: tabular-nums; }
p.source { color: var(--secondary); font-size: 14px; }
.source span { color: var(--muted); margin-right: 10px; }
.formats { margin: 15px 0; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.formats button { width: 100%; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px; padding: 16px; text-align: left; }
.formats button + button { border-top: 1px solid var(--line); }
.formats button:not(:disabled):hover, .formats button:focus-visible { background: var(--pale); outline-offset: -3px; }
.formats svg { color: var(--accent); }
strong, small { display: block; }
strong { font-size: 15px; font-weight: 600; color: var(--ink); }
small { margin-top: 3px; }
@media (max-width: 480px) {
  .formats button { gap: 10px; padding: 13px 10px; }
  p, small { font-size: 12px; }
}
</style>
