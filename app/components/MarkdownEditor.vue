<script setup lang="ts">
import {
  Bold, BookOpenText, CheckCheck, ChevronDown, ChevronUp, Code, CodeXml, Ellipsis, FileText, Heading, ImagePlus, Images, IndentDecrease, IndentIncrease,
  Italic, Lightbulb, Link, List, ListOrdered, ListTodo, Quote, SeparatorHorizontal, Sigma, Strikethrough, Table2, Workflow,
} from '@lucide/vue'
import { alertTitles, codeLanguages, nextListItem, type SourcePosition } from '~/utils/markdown'
import { formatMarkdown, markdownLink, type Format } from '~/utils/formatMarkdown'

defineProps<{ mode: 'write' | 'split' | 'preview' }>()
const expanded = ref(false)
const body = defineModel<string>({ required: true })
const uploading = defineModel<boolean>('uploading', { required: true })
const emit = defineEmits<{ error: [message: string], scroll: [fraction: number] }>()
const { uploadFile, imageNotice } = useStudio()
const dialog = defineModel<'image' | 'table' | 'link' | null>('dialog', { required: true })
const input = ref<HTMLTextAreaElement>()
const picker = ref<HTMLInputElement>()
const dropping = ref(false)
const characters = computed(() => body.value.replace(/\s/g, '').length)
const tools = [
  ['bold', Bold, '加粗', 'B'], ['italic', Italic, '斜体', 'I'], ['strike', Strikethrough, '删除线', 'Shift + X'],
  ['inline', Code, '行内代码'], ['quote', Quote, '引用'],
  ['list', List, '无序列表'], ['ordered', ListOrdered, '有序列表'],
  ['task', ListTodo, '任务清单'], ['done', CheckCheck, '切换完成状态'],
  ['indent', IndentIncrease, '增加缩进'], ['outdent', IndentDecrease, '减少缩进'],
  ['divider', SeparatorHorizontal, '分隔线'], ['link', Link, '链接', 'K'],
] as const

const inserts = [
  { kind: 'fence', icon: CodeXml, label: '代码块', name: '代码块语言',
    options: codeLanguages.map(lang => [lang, lang === 'text' ? '纯文本' : lang]) },
  { kind: 'diagram', icon: Workflow, label: '图表', name: '插入 Mermaid 图表',
    options: [['flowchart', '流程图'], ['sequence', '时序图'], ['architecture', '系统架构图'], ['er', '实体关系图'], ['class', '类图']] },
  { kind: 'formula', icon: Sigma, label: '公式', name: '插入公式',
    options: [['inline', '行内公式'], ['block', '独立公式']] },
  { kind: 'alert', icon: Lightbulb, label: '提示块', name: '插入提示块', options: Object.entries(alertTitles) },
] as const

function format(action: Format, value = '') {
  const field = input.value!
  const edit = formatMarkdown(field.value, field.selectionStart, field.selectionEnd, action, value)
  if (action === 'outdent' && edit.insert === field.value.slice(edit.from, edit.to)) return
  applyEdit(edit)
}

function applyEdit(edit: ReturnType<typeof formatMarkdown>) {
  const field = input.value!
  const direction = field.selectionDirection
  field.focus({ preventScroll: true })
  field.setSelectionRange(edit.from, edit.to)
  // 让格式操作与普通输入共用浏览器的撤销记录。
  if (!document.execCommand('insertText', false, edit.insert)) {
    field.setRangeText(edit.insert)
    body.value = field.value
  }
  field.setSelectionRange(edit.start, edit.end, direction)
}

let leaveOnTab = false
function shortcut(event: KeyboardEvent) {
  if (event.isComposing || event.altKey || event.key === 'Shift') return
  const leave = leaveOnTab
  leaveOnTab = event.key === 'Escape'
  const command = event.ctrlKey || event.metaKey
  if (event.key === 'Tab' && !command && !leave) {
    event.preventDefault()
    format(event.shiftKey ? 'outdent' : 'indent')
    return
  }
  if (event.key === 'Enter' && !command && !event.shiftKey) {
    const field = input.value!
    if (field.selectionStart !== field.selectionEnd) return
    const next = nextListItem(field.value, field.selectionStart)
    if (!next) return
    event.preventDefault()
    applyEdit(next)
    return
  }
  if (!command) return
  const shortcutKey = (event.shiftKey ? 'Shift + ' : '') + event.key.toUpperCase()
  if (shortcutKey === 'Shift + K') {
    event.preventDefault()
    return openDialog('link')
  }
  const tool = tools.find(([, , , key]) => key === shortcutKey)
  if (!tool) return
  event.preventDefault()
  format(tool[0])
}

function selectFormat(event: Event, kind: 'heading' | typeof inserts[number]['kind']) {
  const select = event.target as HTMLSelectElement
  if (kind === 'heading') format(select.value as Format)
  else format(kind, select.value)
  select.value = ''
}

let selection: [number, number]
let replaceAddress = false

function openDialog(kind: 'image' | 'table' | 'link') {
  const field = input.value!
  const { selectionStart: from, selectionEnd: to, value } = field
  selection = [from, to]
  // 从发布检查跳回时已选中原地址，保留链接文字和可选标题。
  replaceAddress = kind === 'link' && from < to && /\]\(\s*<?$/.test(value.slice(0, from))
    && /^>?(?:\s*\)|\s+["'(])/.test(value.slice(to))
  dialog.value = kind
}

function insertLink(title: string, path: string) {
  closeDialog(replaceAddress ? path : markdownLink(body.value.slice(...selection) || title, path))
}

async function closeDialog(value?: string) {
  const action = dialog.value
  dialog.value = null
  await nextTick()
  const field = input.value!
  field.focus({ preventScroll: true })
  field.setSelectionRange(...selection)
  if (value && action) format(action, value)
}

async function upload(file?: File) {
  if (!file || uploading.value) return
  if (picker.value) picker.value.value = ''
  emit('error', '')
  uploading.value = true
  try {
    const result = await uploadFile(file)
    format('image', result.url)
    imageNotice.value = reuseMessage(result)
  } catch (e) {
    emit('error', saveMessage(e))
  } finally {
    uploading.value = false
  }
}

function receive(event: ClipboardEvent | DragEvent) {
  dropping.value = false
  const transfer = 'clipboardData' in event ? event.clipboardData : event.dataTransfer
  const file = transfer?.files[0]
  if (!file) return
  event.preventDefault()
  if (!file.type.startsWith('image/')) return emit('error', '请使用 JPG、PNG 或 GIF 图片。')
  upload(file)
}

function sync() {
  const field = input.value!
  emit('scroll', field.scrollTop / (field.scrollHeight - field.clientHeight || 1))
}
function focus(target?: SourcePosition) {
  const field = input.value!
  if (!target) return field.focus()
  const { line, range } = target
  const start = line === 1 ? 0 : field.value.split('\n', line - 1).join('\n').length + 1
  const end = field.value.indexOf('\n', start)
  field.focus({ preventScroll: true })
  if (range) field.setSelectionRange(start + range[0], start + range[1])
  else field.setSelectionRange(start, end < 0 ? field.value.length : end)

  // 同一行在窄屏会折成多行。用等宽副本测量前文，不改变原文和撤销记录。
  const before = field.cloneNode() as HTMLTextAreaElement
  before.value = field.value.slice(0, field.selectionStart)
  before.style.cssText = `position:absolute;visibility:hidden;overflow:hidden;width:${field.clientWidth}px;min-height:0;height:0`
  field.after(before)
  field.scrollTop = before.scrollHeight - field.clientHeight / 2
  before.remove()
  field.scrollIntoView({ block: 'center' })
}
defineExpose({ sync, focus, applyEdit })
</script>

<template>
  <section class="sheet" aria-label="Markdown 编辑器" :class="{ dropping, split: mode === 'split', previewing: mode === 'preview' }">
    <div class="tool-strip">
      <div class="tool-line">
        <div v-show="mode !== 'preview'" class="toolbar" :class="{ expanded }" role="group" aria-label="Markdown 格式">
          <label class="picker heading-picker" title="标题级别">
            <Heading :size="17" /><span>正文</span><ChevronDown :size="13" />
            <select aria-label="标题级别" @change="selectFormat($event, 'heading')">
              <option value="" selected disabled>标题级别</option>
              <option value="paragraph">普通段落</option>
              <option v-for="(level, i) in ['二', '三', '四', '五', '六']" :key="level" :value="'h' + (i + 2)">
                H{{ i + 2 }} · {{ level }}级标题
              </option>
            </select>
          </label>
          <button v-for="[action, icon, label, key] in tools" :key="action" type="button" :aria-label="label" :class="action"
            :title="key ? label + ' (Ctrl / ⌘ + ' + key + ')' : label" @mousedown.prevent @click="format(action)">
            <component :is="icon" :size="17" />
          </button>
          <button type="button" class="reference" aria-label="插入站内链接" title="插入站内链接 (Ctrl / ⌘ + Shift + K)"
            @mousedown.prevent @click="openDialog('link')"><BookOpenText :size="17" /></button>
          <button type="button" class="table" aria-label="插入表格" title="插入表格或粘贴表格数据"
            @mousedown.prevent @click="openDialog('table')"><Table2 :size="17" /></button>
          <button type="button" class="image" aria-label="插入图片" title="插入图片，也可以直接粘贴或拖入" :disabled="uploading" @click="picker?.click()">
            <ImagePlus :size="17" />
          </button>
          <button type="button" class="gallery" aria-label="打开图片库" title="从图片库插入" :disabled="uploading"
            @mousedown.prevent @click="openDialog('image')"><Images :size="17" /></button>
          <input ref="picker" type="file" accept="image/png,image/jpeg,image/gif" hidden @change="upload(picker?.files?.[0])">
          <label v-for="{ kind, icon, label, name, options } in inserts" :key="kind" class="picker" :class="kind" :title="name">
            <component :is="icon" :size="17" /><span v-if="kind !== 'fence'">{{ label }}</span><ChevronDown :size="12" />
            <select :aria-label="name" @change="selectFormat($event, kind)">
              <option value="" selected disabled>{{ name }}</option>
              <option v-for="[key, text] in options" :key="key" :value="key">{{ text }}</option>
            </select>
          </label>
          <button class="more-format" type="button" :aria-label="expanded ? '收起格式工具' : '更多格式'"
            :title="expanded ? '收起格式工具' : '更多格式 · 图表、公式、提示块和缩进'" :aria-expanded="expanded"
            @mousedown.prevent @click="expanded = !expanded">
            <ChevronUp v-if="expanded" :size="17" /><Ellipsis v-else :size="17" />
          </button>
        </div>
        <slot name="modes" />
      </div>
    </div>
    <div class="panes">
      <div v-show="mode !== 'preview'" class="source">
        <div v-if="mode === 'split'" class="source-head"><CodeXml :size="16" />Markdown</div>
        <div class="manuscript">
          <slot />
          <textarea ref="input" v-model="body" aria-label="正文" aria-describedby="body-keys" spellcheck="false"
            placeholder="从这里开始写，支持 Markdown…"
            @keydown="shortcut" @blur="leaveOnTab = false" @paste="receive" @dragover.prevent="dropping = true"
            @dragleave="dropping = false" @drop="receive" @scroll="sync" />
        </div>
      </div>
      <slot name="proof" />
    </div>
    <div class="metrics">
      <span class="format-label"><FileText :size="14" />Markdown</span>
      <span v-if="uploading" role="status">正在上传图片…</span>
      <span v-else-if="dropping">松开插入图片</span>
      <span id="body-keys">Tab 缩进 · Shift + Tab 减少缩进 · Esc 后按 Tab 离开正文</span>
      <span class="reading-time">{{ characters }} 字<span>符</span><template v-if="characters"> · 约 {{ readMinutes(body) }} 分钟<span>阅读</span></template></span>
      <slot name="actions" />
    </div>
    <LazySiteSearch v-if="dialog === 'link'" :link-text="body.slice(...selection)" :replace-address="replaceAddress"
      @insert="insertLink" @close="closeDialog()" />
    <LazyImageDialog v-if="dialog === 'image'" @select="closeDialog" @close="closeDialog()" />
    <TableDialog v-if="dialog === 'table'" :selected="body.slice(...selection)" @insert="closeDialog" @close="closeDialog()" />
  </section>
</template>

<style scoped>
.sheet {
  display: flex; flex-direction: column; min-width: 0; flex: 1;
  --margin: clamp(24px, 3vw, 56px); --measure: 880px;
}
.sheet.dropping { outline: 2px dashed var(--accent); outline-offset: -7px; background: var(--pale); }
.tool-strip { padding-inline: var(--margin); }
.tool-line, .toolbar, .toolbar button, .picker, .metrics, .format-label, .source-head { display: flex; align-items: center; }
.tool-line { max-width: calc(var(--measure) + 12px); margin: auto; gap: 7px; padding-block: 7px; border-bottom: 1px solid var(--line); }
.toolbar { flex: 1; min-width: 0; flex-wrap: wrap; gap: 2px; }
.toolbar button, .picker { position: relative; color: var(--secondary); border-radius: 6px; height: 33px; width: 32px; justify-content: center; font-size: 13px; }
.toolbar button:hover, .picker:hover, .more-format[aria-expanded=true] { background: var(--pale); color: var(--accent); }
.picker { width: auto; gap: 5px; padding: 0 7px; }
.picker select { opacity: 0; width: 100%; height: 100%; position: absolute; inset: 0; cursor: pointer; }
.picker:focus-within { outline: 2px solid var(--accent); }
.heading-picker > svg:first-child { display: none; }
.toolbar :is(.list, .quote, .more-format) { margin-left: 12px; }
.toolbar :is(.list, .quote, .more-format)::before { position: absolute; content: ''; height: 15px; left: -7px; border-left: 1px solid var(--line); }
.toolbar :is(.inline, .quote) { order: 2; }
.toolbar :is(.table, .image, .gallery, .link, .reference, .fence) { order: 3; }
.more-format { order: 4; }
.toolbar :is(.indent, .outdent, .divider, .done, .diagram, .formula, .alert) { order: 5; }
.toolbar:not(.expanded) :is(.indent, .outdent, .divider, .done, .diagram, .formula, .alert) { display: none; }
.toolbar.expanded::after { content: ''; order: 4; flex-basis: 100%; }
.panes { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr); }
.source, .manuscript { display: flex; flex-direction: column; min-width: 0; }
.manuscript { flex: 1; width: min(var(--measure), 100% - 2 * var(--margin)); margin: 0 auto; padding: clamp(26px, 4.8dvh, 52px) 0 14px; }
textarea {
  min-width: 0; width: 100%; padding: 0; border: 0; outline: none; background: transparent; resize: none;
  flex: 1 1 0; height: 0; min-height: 250px; font: 17px/2 "Cascadia Mono", Consolas, "Liberation Mono", var(--sans); tab-size: 4; caret-color: var(--accent);
}
.metrics { gap: 16px; padding: 7px var(--margin); min-height: 50px; color: var(--muted); font-size: 12px; border-top: 1px solid var(--hairline); }
.format-label { gap: 8px; }
.reading-time { margin-left: auto; white-space: nowrap; font-variant-numeric: tabular-nums; }
#body-keys { display: none; }
@media (any-pointer: fine) and (min-width: 1150px) {
  .sheet:has(textarea:focus) #body-keys { display: inline; }
}
.split .panes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.split .tool-strip, .previewing .tool-strip { border-bottom: 1px solid var(--line); }
.split .tool-line { max-width: none; border: 0; }
.split .source { border-right: 1px solid var(--line); }
.source-head { height: 44px; padding-inline: var(--margin); gap: 9px; color: var(--secondary); font-size: 13px; border-bottom: 1px solid var(--hairline); }
.split .manuscript { padding-top: 28px; }
.split textarea { font-size: 16px; line-height: 1.9; }
.previewing .tool-strip { background: white; position: sticky; top: var(--head-height); z-index: 1; }
.previewing .tool-line { justify-content: center; border: 0; }
@container editor (max-width: 970px) {
  .tool-strip { padding-inline: 16px; }
  .toolbar:not(.expanded) :is(.strike, .inline, .gallery, .ordered, .task) { display: none; }
  .toolbar button { width: 30px; }
}
@container editor (max-width: 700px) {
  .toolbar:not(.expanded) :is(.image, .link, .reference, .table) { display: none; }
  .toolbar :is(.list, .quote, .more-format) { margin: 0; }
  .toolbar :is(.list, .quote, .more-format)::before { content: none; }
  .tool-strip { padding-inline: 12px; border-bottom: 1px solid var(--line); }
  .tool-line { border: 0; align-items: start; gap: 4px; }
  .toolbar { gap: 1px; }
  .manuscript { --margin: clamp(16px, 5vw, 24px); }
  .metrics { gap: 10px; min-height: 46px; }
  .format-label { display: none; }
  .reading-time { margin: 0 auto 0 0; }
  textarea { font-size: 16px; line-height: 1.95; }
}
@container editor (max-width: 530px) {
  .toolbar:not(.expanded) :is(.heading-picker, .quote) { display: none; }
  .toolbar.expanded { width: 100%; }
  .toolbar.expanded :is(button, .picker) { height: 36px; }
  .tool-line:has(.expanded) { flex-wrap: wrap-reverse; }
  .tool-line:has(.expanded) .toolbar { flex-basis: 100%; }
  .picker { padding: 0 5px; }
  .toolbar button { width: 32px; min-height: 36px; }
  .toolbar.expanded::after { display: none; }
  .tool-strip { padding-inline: 9px; }
  .manuscript { padding-top: 22px; }
  .metrics { padding-inline: 12px; gap: 5px; }
  .reading-time span { display: none; }
}
@container editor (max-width: 375px) {
  .toolbar:not(.expanded) .list { display: none; }
  .toolbar button { width: 30px; }
}
</style>
