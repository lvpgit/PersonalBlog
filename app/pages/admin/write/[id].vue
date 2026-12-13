<script setup lang="ts">
import { Bold, Code, Heading2, ImagePlus, Link as LinkIcon, Plus, Send } from '@lucide/vue'
import type { Article, Entry } from '~/utils/notebook'

definePageMeta({ layout: 'studio', middleware: 'author' })
const route = useRoute()
const app = useNuxtApp()
const { refreshPosts } = useNotebook()
const { send } = useStudio()
const saving = ref(false)
const { projects, projectById } = usePortfolio()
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
const form = reactive({
  title: original?.title ?? '',
  body: original?.body ?? '',
  summary: original?.summary ?? '',
  project: original?.project ?? (isNew ? projectById(String(route.query.project))?.id : '') ?? '',
  tags: original?.tags.join('，') ?? '',
})
const postId = isNew ? crypto.randomUUID() : id
const snapshot = ref(JSON.stringify(form))
const dirty = computed(() => JSON.stringify(form) !== snapshot.value)
const preview = ref(false)
const error = ref('')
const bodyInput = ref<HTMLTextAreaElement>()
const imageInput = ref<HTMLInputElement>()
const uploading = ref(false)
const article = computed<Article>(() => ({
  id: postId,
  title: form.title.trim(),
  date: original?.date ?? localDate(new Date()),
  tags: [...new Set(form.tags.split(/[,，]/).map(tag => tag.trim()).filter(Boolean))],
  project: form.project || undefined,
  body: form.body,
  summary: form.summary.trim(),
}))
useHead({ title: isNew ? '写文章' : '编辑文章' })

async function submit(publish: boolean) {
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
    })
    snapshot.value = submitted
    if (publish) {
      app.$notify('articles')
      await refreshPosts()
      clearNuxtData('article:' + postId)
    }
    if (dirty.value) return
    if (publish) await navigateTo('/articles/' + postId, { replace: true })
    else if (isNew) await navigateTo('/admin/write/' + postId, { replace: true })
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    saving.value = false
  }
}

function wrap(start: string, placeholder: string, end = '') {
  const field = bodyInput.value
  if (!field) return
  const from = field.selectionStart
  const to = field.selectionEnd
  const content = form.body.slice(from, to) || placeholder
  form.body = form.body.slice(0, from) + start + content + end + form.body.slice(to)
  nextTick(() => {
    field.focus()
    field.setSelectionRange(from + start.length, from + start.length + content.length)
  })
}

async function uploadImage() {
  const file = imageInput.value?.files?.[0]
  if (!file) return
  imageInput.value!.value = ''
  if (file.size > 5 * 1024 * 1024) {
    error.value = '图片不能超过 5 MB。'
    return
  }
  const data = new FormData()
  data.append('file', file)
  uploading.value = true
  error.value = ''
  try {
    const image = await send<{ url: string }>('admin/images', data, 'POST')
    wrap('![', '图片说明', '](' + image.url + ')')
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    uploading.value = false
  }
}

function keydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    if (!creatingProject.value) submit(false)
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
  window.addEventListener('keydown', keydown)
  window.addEventListener('beforeunload', beforeUnload)
})
onUnmounted(() => {
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('beforeunload', beforeUnload)
})
</script>

<template>
  <div v-if="isNew || original" class="writer shell">
    <div class="top">
      <h1>{{ isNew ? '写文章' : '编辑文章' }}</h1>
      <span class="save-state" role="status">{{ saving ? '正在保存…' : dirty ? '有未保存修改' : entry?.draft ? '草稿已保存' : '' }}</span>
      <span class="spacer" />
      <div class="actions">
        <button class="secondary" :disabled="uploading" @click="preview = !preview">{{ preview ? '继续编辑' : '预览' }}</button>
        <button class="secondary" :disabled="saving || uploading" @click="submit(false)">保存草稿</button>
        <button class="primary" :disabled="saving || uploading" @click="submit(true)"><Send :size="15" />{{ entry?.published ? '更新发布' : '发布文章' }}</button>
      </div>
    </div>
    <p v-if="error" role="alert" class="error-text">{{ error }}</p>

    <div v-show="!preview" class="editor">
      <div class="sheet">
        <input v-model="form.title" type="text" maxlength="120" aria-label="文章标题" placeholder="文章标题">
        <div class="toolbar" role="group" aria-label="Markdown 格式">
          <button aria-label="二级标题" title="二级标题" @click="wrap('## ', '小标题')"><Heading2 :size="19" /></button>
          <button aria-label="加粗" title="加粗" @click="wrap('**', '加粗文字', '**')"><Bold :size="17" /></button>
          <button aria-label="代码块" title="代码块" @click="wrap('~~~\n', '代码', '\n~~~')"><Code :size="19" /></button>
          <button aria-label="链接" title="链接" @click="wrap('[', '链接文字', '](https://)')"><LinkIcon :size="16" /></button>
          <button aria-label="插入图片" title="插入 JPG、PNG 或 GIF 图片（最大 5 MB）" :disabled="uploading" @click="imageInput?.click()"><ImagePlus :size="17" /></button>
          <input ref="imageInput" type="file" accept="image/png,image/jpeg,image/gif" hidden @change="uploadImage">
          <span class="spacer" />
          <span>{{ uploading ? '上传中…' : 'Markdown' }}</span>
        </div>
        <textarea ref="bodyInput" v-model="form.body" aria-label="正文" placeholder="从这里开始写，支持 Markdown…" />
      </div>
      <aside>
        <h2>文章设置</h2>
        <div class="field">
          <div class="project-label">
            <label for="project">所属项目（选填）</label>
            <button type="button" @click="creatingProject = true"><Plus :size="15" />新建项目</button>
          </div>
          <select id="project" v-model="form.project">
            <option value="">不关联项目（技术笔记）</option>
            <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </div>
        <label class="field">标签
          <input v-model="form.tags" type="text" placeholder="多个标签用逗号分隔" maxlength="150">
        </label>
        <label class="field">摘要
          <textarea v-model="form.summary" rows="4" maxlength="220" placeholder="用一两句话概括文章…"></textarea>
        </label>
        <p>不选项目也可以发布。关联项目后，文章还会出现在该项目的开发记录中。草稿仅自己可见。</p>
      </aside>
    </div>
    <ProjectDialog v-if="creatingProject" in-editor @saved="form.project = $event.id" @close="creatingProject = false" />
    <div v-if="preview" class="preview">
      <ArticleBody :post="article" preview />
      <p v-if="!article.body.trim()" class="empty">正文还是空的，返回编辑试写几行吧。</p>
    </div>
  </div>
  <div v-else class="inner empty">
    <p>未找到这篇文章。</p>
    <NuxtLink class="primary" to="/admin">返回文章管理</NuxtLink>
  </div>
</template>

<style scoped>
.writer { max-width: 1260px; padding-block: clamp(22px, 3vw, 44px) 60px; }
.project-label, .project-label button { display: flex; align-items: center; }
.project-label { justify-content: space-between; gap: 4px; flex-wrap: wrap; }
.project-label button { gap: 3px; color: var(--accent); padding-block: 5px; margin-block: -5px; }
.field, aside { min-width: 0; grid-template-columns: minmax(0, 1fr); }
.top, .toolbar, .actions { display: flex; align-items: center; }
.top { gap: 16px; margin-bottom: 26px; }
.top h1 { font: 650 clamp(28px, 3vw, 39px)/1.4 var(--serif); }
.save-state { color: var(--muted); font-size: 13px; }
.actions { gap: 12px; }
.error-text { margin: 0 0 18px; }
.editor { display: grid; grid-template-columns: minmax(0, 1fr) 294px; align-items: start; gap: clamp(18px, 2vw, 32px); }
.sheet, aside { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 24px; }
.sheet { display: flex; flex-direction: column; min-width: 0; padding: 30px; }
.sheet input, .sheet textarea { width: 100%; padding: 0; border: 0; border-radius: 0; outline: none; }
.sheet input { font-size: 28px; line-height: 1.45; font-weight: 600; }
.sheet:focus-within { border-color: #829fdb; }
.toolbar { gap: 4px; border-block: 1px solid var(--hairline); margin: 20px 0; padding-block: 5px; font: 13px var(--mono); color: var(--muted); }
.toolbar button { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 6px; color: var(--secondary); }
.toolbar button:hover { background: var(--pale); color: var(--accent); }
.sheet textarea { resize: vertical; min-height: max(370px, 43vh); font: 16px/1.9 var(--mono); }
aside { display: grid; gap: 20px; }
aside h2 { font-size: 18px; font-weight: 550; }
aside p { color: var(--muted); font-size: 13px; line-height: 1.9; }
.preview { width: min(100%, var(--reading-width)); margin: 40px auto; }
@media (max-width: 840px) {
  .editor { grid-template-columns: minmax(0, 1fr); }
  .sheet { padding: 22px; }
  .top { flex-wrap: wrap; }
  .sheet textarea { min-height: 300px; }
}
@media (max-width: 600px) {
  .actions { width: 100%; gap: 8px; flex-wrap: wrap; }
  .actions button { flex: auto; padding: 10px 9px; font-size: 14px; gap: 6px; }
  .sheet, aside { padding: 18px 15px; }
  .sheet input { font-size: 22px; }
  .top { margin-bottom: 16px; }
  .toolbar button { width: 33px; }
  .toolbar { margin: 13px 0; font-size: 11px; gap: 2px; }
}
@media (max-width: 365px) {
  .primary svg { display: none; }
  .actions button { padding-inline: 6px; font-size: 13px; }
}
</style>
