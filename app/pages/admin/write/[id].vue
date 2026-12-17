<script setup lang="ts">
import { ArrowLeft, Columns2, Eye, FileDown, FileUp, Globe, History, LockKeyhole, PenLine, Plus, Send } from '@lucide/vue'
import type { FetchError } from 'ofetch'
import { downloadMarkdown, noteTags } from '~/utils/markdownFile'
import type { Article, Entry } from '~/utils/notebook'

// 首次自动保存会给新稿分配正式网址，保持编辑器实例以保留光标和输入法状态。
definePageMeta({ layout: 'studio', middleware: 'author', key: 'writer' })
const route = useRoute()
const app = useNuxtApp()
const { send } = useStudio()
const saving = ref(false)
const { managed: projects, managedById, refreshPortfolio } = usePortfolio()
const creatingProject = ref(false)
const id = String(route.params.id)
const isNew = id === 'new'
const entry = ref<Entry>()
if (!isNew) {
  entry.value = await $fetch<Entry>('/api/admin/articles/' + id).catch((failure) => {
    if (failure.status !== 404) throw failure
    return undefined
  })
}
const original = entry.value?.draft || entry.value?.published
function fields(post?: Article) {
  return {
    title: post?.title ?? '',
    body: post?.body ?? '',
    summary: post?.summary ?? '',
    project: post?.project ?? (!post && isNew ? managedById(String(route.query.project))?.id : '') ?? '',
    tags: post?.tags.join('，') ?? '',
  }
}
const form = reactive(fields(original))
const importing = ref(false)
const blank = computed(() => !entry.value && !form.title && !form.body && !form.summary && !form.tags)
const showHistory = ref(!!entry.value?.published && route.query.history === '1')
const restored = ref('')
const postId = isNew ? crypto.randomUUID() : id
const snapshot = ref(JSON.stringify(form))
const dirty = computed(() => JSON.stringify(form) !== snapshot.value)
const hidden = computed(() => managedById(form.project)?.hidden)
const autoSaved = ref(false)
const modes = [['write', '编辑', PenLine], ['split', '分屏', Columns2], ['preview', '预览', Eye]] as const
const mode = ref<typeof modes[number][0]>('write')
const linked = ref(true)
const editor = ref<{ sync: () => void, focus: () => void }>()
const paper = ref<HTMLElement>()
const compact = window.matchMedia('(max-width: 1000px)')
function singlePane() {
  if (compact.matches && mode.value === 'split') mode.value = 'write'
}
function scrollPreview(fraction: number) {
  if (mode.value !== 'split' || !linked.value || !paper.value) return
  const page = paper.value
  page.scrollTop = (page.scrollHeight - page.clientHeight) * fraction
}
watch([mode, linked], () => editor.value?.sync(), { flush: 'post' })

// 全文预览和编辑共用页面滚动，分屏的同步滚动单独处理。
let previewY = 0
let editingY = 0
watch(mode, async (next, previous) => {
  if (previous === 'preview') previewY = window.scrollY
  else if (next === 'preview') editingY = window.scrollY
  else return
  await nextTick()
  window.scrollTo(0, next === 'preview' ? previewY : editingY)
})

function enterBody(event: KeyboardEvent) {
  if (event.isComposing) return
  event.preventDefault()
  editor.value?.focus()
}

const error = ref('')
const uploading = ref(false)
const editorDialog = ref<'image' | 'table' | null>(null)
const article = computed<Article>(() => ({
  id: postId,
  title: form.title.replace(/\n+/g, ' ').trim(),
  date: original?.date ?? localDate(new Date()),
  tags: noteTags(form.tags),
  project: form.project || undefined,
  body: form.body,
  summary: form.summary.trim(),
}))
// 隐藏时复用上次预览，保留代码的展开与换行状态，避免每次输入都渲染正文。
const previewPost = computed<Article | undefined>(last => mode.value === 'write' ? last : article.value)
useHead(() => ({ title: entry.value ? '编辑文章' : '写文章' }))

watch(form, () => { error.value = '' })
watch([form, saving, uploading, editorDialog, creatingProject, showHistory], (_, __, onCleanup) => {
  if (!dirty.value || !article.value.title || saving.value || uploading.value || editorDialog.value || creatingProject.value || showHistory.value || error.value) return
  const timer = setTimeout(() => submit(false, true), 3000)
  onCleanup(() => clearTimeout(timer))
})

async function submit(publish: boolean, automatic = false) {
  if (saving.value || uploading.value) return
  error.value = ''
  if (!article.value.title) {
    error.value = '请先填写文章标题。'
    return
  }
  if (publish && !article.value.body.trim()) {
    error.value = '写些正文后再发布，或者先保存为草稿。'
    return
  }
  saving.value = true
  const submitted = JSON.stringify(form)
  try {
    entry.value = await send<Entry>('admin/articles', {
      article: article.value, publish, version: entry.value?.changedAt,
      projectHidden: publish ? hidden.value : undefined,
    })
    snapshot.value = submitted
    autoSaved.value = automatic
    restored.value = ''
    app.$notify(publish ? 'articles' : 'draft')
    if (dirty.value) return
    if (publish) {
      const visible = !managedById(entry.value.published?.project)?.hidden
      await navigateTo(visible ? '/articles/' + postId : '/admin', { replace: true })
    } else if (route.params.id === 'new') {
      await navigateTo('/admin/write/' + postId, { replace: true })
    }
  } catch (e) {
    error.value = saveMessage(e)
    if (publish && form.project && (e as FetchError).status === 409) await refreshPortfolio(true)
  } finally {
    saving.value = false
  }
}

function closeHistory() {
  showHistory.value = false
  if (route.query.history === '1') navigateTo(route.path, { replace: true })
}

function loadDraft(result: Entry, message: string) {
  entry.value = result
  Object.assign(form, fields(result.draft))
  snapshot.value = JSON.stringify(form)
  restored.value = message
  error.value = ''
  mode.value = 'write'
}

function imported(result: Entry) {
  loadDraft(result, '已导入为新草稿')
  importing.value = false
  navigateTo('/admin/write/' + postId, { replace: true })
}

function restoreDraft(result: Entry, message: string) {
  loadDraft(result, message)
  app.$notify('draft')
  closeHistory()
}

function keydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    if (!importing.value && !creatingProject.value && !editorDialog.value && !showHistory.value) submit(false)
  }
}

function beforeUnload(e: BeforeUnloadEvent) {
  if (!dirty.value) return
  e.preventDefault()
  e.returnValue = true
}

onBeforeRouteLeave(() => {
  if (dirty.value) return window.confirm('还有未保存的修改。确定放弃修改并离开吗？')
})
onMounted(() => {
  compact.addEventListener('change', singlePane)
  window.addEventListener('keydown', keydown)
  window.addEventListener('beforeunload', beforeUnload)
})
onUnmounted(() => {
  compact.removeEventListener('change', singlePane)
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('beforeunload', beforeUnload)
})
</script>

<template>
  <div v-if="isNew || original" class="writer shell">
    <div class="file-actions">
      <NuxtLink class="back" to="/admin"><ArrowLeft :size="16" />返回文章管理</NuxtLink>
      <button v-if="blank" class="back" :disabled="uploading" @click="importing = true">
        <FileUp :size="16" />导入 Markdown
      </button>
      <button v-else class="back" :disabled="uploading" title="下载当前内容，包含未保存的修改" @click="downloadMarkdown(article)">
        <FileDown :size="16" />导出 Markdown
      </button>
    </div>
    <div class="top" :class="{ reviewing: mode === 'preview' }">
      <div class="headline">
        <h1>{{ entry ? '编辑文章' : '写文章' }}</h1>
        <span class="save-state" role="status">
          <template v-if="saving">正在保存…</template>
          <template v-else-if="dirty">有未保存修改</template>
          <template v-else-if="restored">{{ restored }}</template>
          <template v-else-if="entry?.draft">{{ autoSaved ? '草稿已自动保存' : '草稿已保存' }}</template>
          <template v-else-if="entry?.published?.withdrawn">已撤回</template>
        </span>
      </div>
      <div class="controls">
        <div class="modes" role="group" aria-label="写作视图">
          <button v-for="[key, label, icon] in modes" :key="key" :class="key" :aria-pressed="mode === key"
            :disabled="uploading" @click="mode = key"><component :is="icon" :size="16" />{{ label }}</button>
        </div>
        <div class="actions">
          <button class="secondary" :disabled="saving || uploading" @click="submit(false)">保存草稿</button>
          <button class="primary" :disabled="saving || uploading" aria-describedby="publish-visibility" @click="submit(true)">
            <Send :size="15" />{{ entry?.published?.withdrawn ? '重新发布' : entry?.published ? '更新发布' : '发布文章' }}
          </button>
        </div>
      </div>
    </div>
    <div class="publication">
      <button v-if="entry?.published" class="history-button" :disabled="saving || uploading" @click="showHistory = true">
        <History :size="16" />历史版本
      </button>
      <p id="publish-visibility" role="status" :class="{ private: hidden }">
        <template v-if="hidden"><LockKeyhole :size="14" />发布后仅自己可见，项目公开时一并展示。</template>
        <template v-else><Globe :size="14" />发布后所有访客可见</template>
      </p>
    </div>
    <p v-if="error" role="alert" class="error-text">{{ error }}</p>

    <div class="workbench" :class="mode">
      <MarkdownEditor v-show="mode !== 'preview'" ref="editor" v-model="form.body" v-model:uploading="uploading" v-model:dialog="editorDialog"
        @scroll="scrollPreview" @error="error = $event">
        <div class="title" :data-title="form.title">
          <textarea v-model="form.title" rows="1" maxlength="120" aria-label="文章标题" placeholder="文章标题"
            @keydown.enter="enterBody" />
        </div>
      </MarkdownEditor>
      <aside v-show="mode === 'write'">
        <h2>文章设置</h2>
        <div class="field">
          <div class="project-label">
            <label for="project">所属项目（选填）</label>
            <button type="button" @click="creatingProject = true"><Plus :size="15" />新建项目</button>
          </div>
          <select id="project" v-model="form.project">
            <option value="">不关联项目（技术笔记）</option>
            <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}{{ p.hidden ? '（已隐藏）' : '' }}</option>
          </select>
        </div>
        <label class="field">标签
          <input v-model="form.tags" type="text" placeholder="多个标签用逗号分隔" maxlength="150">
        </label>
        <label class="field">摘要
          <textarea v-model="form.summary" rows="4" maxlength="220" placeholder="用一两句话概括文章…"></textarea>
        </label>
        <p>填写标题后，停止输入 3 秒会自动保存草稿。已发布的文章在更新发布前保持原样。</p>
      </aside>
      <section v-if="previewPost" v-show="mode !== 'write'" class="proof" aria-label="文章预览">
        <div v-if="mode === 'split'" class="preview-head">
          <span><Eye :size="16" />实时预览</span>
          <label><input v-model="linked" type="checkbox">同步滚动</label>
        </div>
        <div ref="paper" class="proof-page">
          <ArticleBody :post="previewPost" preview />
          <p v-if="!previewPost.body.trim()" class="empty">正文还是空的，试着写几行吧。</p>
        </div>
      </section>
    </div>
    <LazyMarkdownImport v-if="importing" :draft-id="postId" :project="form.project" @created="imported" @close="importing = false" />
    <LazyArticleHistory v-if="showHistory && entry" :entry="entry" :working="article" :dirty="dirty"
      @close="closeHistory" @restored="restoreDraft" />
    <ProjectDialog v-if="creatingProject" in-editor @saved="form.project = $event.id" @close="creatingProject = false" />
  </div>
  <div v-else class="inner empty">
    <p>未找到这篇文章。</p>
    <NuxtLink class="primary" to="/admin">返回文章管理</NuxtLink>
  </div>
</template>

<style scoped>
:global(html:has(.writer .reviewing)) { scroll-padding-top: 0; }
.writer { max-width: 1380px; padding-block: clamp(12px, 1.35vw, 22px) 60px; }
.file-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.file-actions .back { gap: 6px; min-height: 36px; margin: 0; }
.project-label, .project-label button, .publication, .headline, .modes, .modes button, .actions,
.preview-head, .preview-head span, .preview-head label { display: flex; align-items: center; }
.project-label { justify-content: space-between; gap: 4px; flex-wrap: wrap; }
.project-label button { gap: 3px; color: var(--accent); padding-block: 5px; margin-block: -5px; }
.field, aside { min-width: 0; grid-template-columns: minmax(0, 1fr); }
.top { display: grid; align-items: center; grid-template-columns: 1fr auto 1fr; gap: 16px; }
.controls { display: contents; }
.top.reviewing, .reviewing .controls { position: sticky; top: 0; z-index: 1; padding-block: 8px; background: var(--paper); border-bottom: 1px solid var(--line); }
.publication { flex-wrap: wrap; gap: 6px 16px; margin: 7px 0 16px; }
.headline { gap: 12px; flex-wrap: wrap; }
.headline h1 { font: 650 clamp(28px, 3vw, 39px)/1.4 var(--serif); }
.save-state { color: var(--muted); font-size: 13px; }
.modes { padding: 4px; background: #e6eefb; border-radius: 11px; gap: 2px; }
.modes button { min-height: 36px; gap: 6px; font-size: 14px; color: var(--secondary); padding: 5px 16px; border-radius: 8px; }
.modes button[aria-pressed=true] { color: var(--accent); background: white; font-weight: 550; box-shadow: 0 2px 7px #14306413; }
.actions { justify-content: flex-end; gap: 12px; }
.error-text { margin: 0 0 18px; }
.workbench { display: grid; grid-template-columns: minmax(0, 1fr) 294px; align-items: start; gap: clamp(18px, 2vw, 32px); }
.workbench.split { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.preview :deep(.prose :is(button, pre, a)) { scroll-margin-top: 82px; }
.workbench.preview { display: block; width: min(100%, var(--reading-width)); margin: 40px auto; }
.sheet, aside, .split .proof { background: #fff; border: 1px solid var(--line); border-radius: 15px; box-shadow: 0 12px 40px #234f9806; }
.title { display: grid; font-size: 27px; line-height: 1.5; font-weight: 600; }
.title::after, .title textarea { grid-area: 1 / 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.title::after { content: attr(data-title) ' '; visibility: hidden; }
.title textarea { width: 100%; padding: 0; border: 0; background: transparent; resize: none; outline: none; }
aside { padding: 23px; display: grid; gap: 20px; }
aside h2 { font-size: 18px; font-weight: 550; }
aside p { color: var(--muted); font-size: 13px; line-height: 1.9; }
.history-button { display: inline-flex; align-items: center; gap: 6px; color: var(--secondary); font-size: 14px; min-height: 32px; }
.history-button:hover { color: var(--accent); }
#publish-visibility { margin-left: auto; display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--muted); }
#publish-visibility.private { color: #895018; }
.split .proof { align-self: stretch; display: flex; flex-direction: column; contain: size; overflow: hidden; }
.preview-head { justify-content: space-between; padding: 16px 23px; font-size: 14px; background: #f8fafe; border-bottom: 1px solid var(--hairline); }
.preview-head span, .preview-head label { gap: 7px; }
.preview-head span { font-weight: 550; color: var(--accent); }
.preview-head label { color: var(--secondary); cursor: pointer; font-size: 13px; }
.preview-head input { margin: 0; width: 15px; height: 15px; accent-color: var(--accent); }
.split .proof-page { overflow: auto; padding: 22px 26px 40px; }
.split :deep(.article-heading h1) { font-size: 30px; }
.split :deep(.prose) { font-size: 16px; }
.split :deep(.folded pre > *) { max-height: none; }
.split :deep([data-fold]) { display: none; }
@media (max-width: 1000px) {
  .modes button.split { display: none; }
  .headline { gap: 5px 12px; }
}
@media (max-width: 840px) {
  .workbench.write { grid-template-columns: minmax(0, 1fr); }
  .top { display: contents; }
  .headline { margin-bottom: 9px; }
  .controls { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .history-button { font-size: 13px; }
  .title { font-size: 23px; }
}
@media (max-width: 620px) {
  .writer { width: calc(100% - 28px); }
  .modes { padding: 3px; }
  .modes button { padding: 5px 9px; }
  .modes svg, .actions svg { display: none; }
  .actions { gap: 6px; }
  .actions button { padding: 9px 10px; white-space: nowrap; }
  aside { padding: 18px; }
}
@media (max-width: 365px) {
  .modes button, .actions button { padding-inline: 7px; font-size: 13px; }
}
</style>
