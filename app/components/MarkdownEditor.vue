<script setup lang="ts">
import {
  Bold, CheckCheck, ChevronDown, Code, CodeXml, Heading, ImagePlus, Images, IndentDecrease, IndentIncrease,
  Italic, Lightbulb, Link, List, ListOrdered, ListTodo, Quote, SeparatorHorizontal, Sigma, Strikethrough, Table2, Workflow,
} from '@lucide/vue'
import { alertTitles, codeLanguages, nextListItem, type SourcePosition } from '~/utils/markdown'
import { formatMarkdown, type Format } from '~/utils/formatMarkdown'

const body = defineModel<string>({ required: true })
const uploading = defineModel<boolean>('uploading', { required: true })
const emit = defineEmits<{ error: [message: string], scroll: [fraction: number] }>()
const { uploadFile } = useStudio()
const dialog = defineModel<'image' | 'table' | null>('dialog', { required: true })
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

function openDialog(kind: 'image' | 'table') {
  const field = input.value!
  selection = [field.selectionStart, field.selectionEnd]
  dialog.value = kind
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
    format('image', await uploadFile(file))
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
defineExpose({ sync, focus })
</script>

<template>
  <section class="sheet" aria-label="Markdown 编辑器" :class="{ dropping }">
    <slot />
    <div class="toolbar" role="group" aria-label="Markdown 格式">
      <label class="picker" title="标题级别">
        <Heading :size="18" /><span>标题</span><ChevronDown :size="14" />
        <select aria-label="标题级别" @change="selectFormat($event, 'heading')">
          <option value="" selected disabled>标题级别</option>
          <option value="paragraph">普通段落</option>
          <option v-for="(level, i) in ['二', '三', '四', '五', '六']" :key="level" :value="'h' + (i + 2)">
            H{{ i + 2 }} · {{ level }}级标题
          </option>
        </select>
      </label>
      <button v-for="[action, icon, label, key] in tools" :key="action" type="button" :aria-label="label"
        :title="key ? label + ' (Ctrl / ⌘ + ' + key + ')' : label" @mousedown.prevent @click="format(action)">
        <component :is="icon" :size="18" />
      </button>
      <button type="button" aria-label="插入表格" title="插入表格或粘贴表格数据"
        @mousedown.prevent @click="openDialog('table')"><Table2 :size="18" /><span>表格</span></button>
      <button type="button" aria-label="插入图片" title="插入图片，也可以直接粘贴或拖入" :disabled="uploading" @click="picker?.click()">
        <ImagePlus :size="18" /><span>图片</span>
      </button>
      <button type="button" aria-label="打开图片库" title="从图片库插入" :disabled="uploading"
        @mousedown.prevent @click="openDialog('image')"><Images :size="18" /><span>图片库</span></button>
      <input ref="picker" type="file" accept="image/png,image/jpeg,image/gif" hidden @change="upload(picker?.files?.[0])">
      <label v-for="{ kind, icon, label, name, options } in inserts" :key="kind" class="picker insert" :title="name">
        <component :is="icon" :size="17" /><span>{{ label }}</span><ChevronDown :size="13" />
        <select :aria-label="name" @change="selectFormat($event, kind)">
          <option value="" selected disabled>{{ name }}</option>
          <option v-for="[key, text] in options" :key="key" :value="key">{{ text }}</option>
        </select>
      </label>
    </div>
    <textarea ref="input" v-model="body" aria-label="正文" aria-describedby="body-keys" spellcheck="false" placeholder="从这里开始写，支持 Markdown…"
      @keydown="shortcut" @blur="leaveOnTab = false" @paste="receive" @dragover.prevent="dropping = true" @dragleave="dropping = false" @drop="receive" @scroll="sync" />
    <div class="metrics">
      <span>{{ characters }} 字符 · 约 {{ readMinutes(body) }} 分钟</span>
      <span v-if="uploading" role="status">正在上传图片…</span>
      <span v-else-if="dropping">松开插入图片</span>
      <template v-else>
        <span class="paste-hint">支持粘贴或拖入图片</span>
        <span id="body-keys">Tab 缩进 · Shift + Tab 减少缩进 · Esc 后按 Tab 离开正文</span>
      </template>
    </div>
    <LazyImageDialog v-if="dialog === 'image'" @select="closeDialog" @close="closeDialog()" />
    <TableDialog v-if="dialog === 'table'" :selected="body.slice(...selection)" @insert="closeDialog" @close="closeDialog()" />
  </section>
</template>

<style scoped>
.sheet { container-type: inline-size; min-width: 0; display: flex; flex-direction: column; gap: 17px; padding: 26px 29px 15px; }
.sheet:focus-within { border-color: #96afe3; }
.sheet.dropping { outline: 2px dashed var(--accent); outline-offset: -7px; background: #edf5ff; }
.toolbar { display: grid; grid-template-columns: 74px repeat(16, minmax(0, 1fr)) 90px 74px 74px 88px; gap: 2px; border-block: 1px solid var(--hairline); padding-block: 7px; }
.toolbar button, .picker, .metrics { display: flex; align-items: center; }
.toolbar button, .picker { position: relative; color: var(--secondary); border-radius: 6px; height: 36px; min-width: 0; justify-content: center; }
.toolbar button:hover, .picker:hover { background: var(--pale); color: var(--accent); }
.toolbar button, .picker { font-size: 13px; gap: 4px; }
.toolbar button span { display: none; }
.picker select { opacity: 0; width: 100%; height: 100%; position: absolute; inset: 0; cursor: pointer; }
.picker:focus-within { outline: 2px solid var(--accent); }
@container (width > 1010px) {
  .toolbar :is(:nth-child(7), :nth-child(13))::before { content: ''; position: absolute; left: -1px; height: 17px; border-left: 1px solid var(--line); }
}
textarea { min-width: 0; width: 100%; padding: 0; border: none; outline: none; background: transparent; resize: vertical; height: clamp(370px, 48dvh, 780px); min-height: 250px; font: 16px/1.9 var(--mono); tab-size: 4; }
.metrics { justify-content: space-between; flex-wrap: wrap; gap: 6px; border-top: 1px solid var(--hairline); color: var(--muted); font-size: 13px; padding-top: 12px; }
#body-keys { display: none; }
@media (any-pointer: fine) {
  textarea:focus ~ .metrics .paste-hint { display: none; }
  textarea:focus ~ .metrics #body-keys { display: inline; }
}
@media (max-width: 1240px) {
  .sheet { padding: 22px 19px 15px; }
}
@container (max-width: 1010px) {
  .toolbar { grid-template-columns: repeat(14, minmax(0, 1fr)); row-gap: 4px; }
  .picker:not(.insert) { gap: 0; }
  .picker:not(.insert) span { display: none; }
  .toolbar button:has(span), .insert { grid-column: span 2; }
  .toolbar button span { display: inline; }
}
@container (max-width: 580px) {
  .toolbar { grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .toolbar button:has(span), .insert { grid-column: auto; }
  .toolbar button span, .insert > svg:first-child { display: none; }
  .toolbar button, .picker { height: 39px; }
  .picker { gap: 1px; font-size: 12px; }
}
@container (max-width: 395px) {
  .insert > svg:last-of-type { display: none; }
  .insert { white-space: nowrap; }
}
@media (max-width: 620px) {
  .sheet { padding: 18px 14px 13px; gap: 13px; }
  .paste-hint { display: none; }
  textarea { height: 44dvh; }
}
</style>
