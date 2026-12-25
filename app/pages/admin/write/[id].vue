<script setup lang="ts">
import {
  ArrowLeft, ClipboardCheck, Clock3, Columns2, Eye, FileDown, FileUp, Globe, History,
  LoaderCircle, LockKeyhole, MonitorSmartphone, PenLine, Plus, Send,
} from '@lucide/vue'
import type { FetchError } from 'ofetch'
import type { LocalDraft } from '~/utils/localDrafts'
import type { SourcePosition } from '~/utils/markdown'
import { downloadMarkdown, noteTags } from '~/utils/markdownFile'
import { checkPublication, type PublicationReport } from '~/utils/publication'
import type { Article, Entry } from '~/utils/notebook'

// 首次自动保存会给新稿分配正式网址，保持编辑器实例以保留光标和输入法状态。
definePageMeta({ layout: 'studio', middleware: 'author', key: 'writer' })
const route = useRoute()
const app = useNuxtApp()
const { send } = useStudio()
const saving = ref(false)
const { managed: projects, managedById, refreshPortfolio } = usePortfolio()
const creatingProject = ref(false)
const creatingSeries = ref(false)
const { data: series, error: seriesError } = await useManagedSeries()
if (seriesError.value) throw seriesError.value
const id = String(route.params.id)
function readEntry(articleId: string) {
  return $fetch<Entry>('/api/admin/articles/' + articleId).catch((failure) => {
    if (failure.status !== 404) throw failure
    return undefined
  })
}
const entry = ref(id === 'new' ? undefined : await readEntry(id))
// 本机暂存的原文可能已经删除，此时只允许恢复为新稿。
const isNew = id === 'new' || (!entry.value && route.hash.startsWith('#local-'))
const version = ref(entry.value?.changedAt)
const original = entry.value?.draft || entry.value?.published
function fields(post?: Article) {
  return {
    title: post?.title ?? '',
    body: post?.body ?? '',
    summary: post?.summary ?? '',
    project: post?.project ?? (!post && isNew ? managedById(String(route.query.project))?.id : '') ?? '',
    seriesId: post?.seriesId ?? (!post && isNew ? series.value.find(s => s.id === route.query.series)?.id : '') ?? '',
    tags: post?.tags.join('，') ?? '',
  }
}
const form = reactive(fields(original))
const importing = ref(false)
const blank = computed(() => !entry.value && !form.title && !form.body && !form.summary && !form.tags)
const showHistory = ref(!!entry.value && route.query.history === '1')
const restored = ref('')
const postId = ref(isNew ? crypto.randomUUID() : id)
const snapshot = ref(JSON.stringify(form))
const dirty = computed(() => JSON.stringify(form) !== snapshot.value)
const { localSaved, localError, locked, persist, resume } = useLocalDraft(postId, form, version, dirty)
const offline = ref(!navigator.onLine)
const retry = ref(false)
const conflict = shallowRef<{ latest?: Entry }>()
const comparing = ref(false)
const localStatus = computed(() => {
  if (conflict.value) return '本机修改已暂存'
  if (offline.value) return '离线 · 已暂存本机'
  return article.value.title ? '已暂存本机，待同步' : '已暂存本机，填写标题后同步'
})
const hidden = computed(() => managedById(form.project)?.hidden)
const autoSaved = ref(false)
const modes = [['write', '编辑', PenLine], ['split', '分屏', Columns2], ['preview', '预览', Eye]] as const
const mode = ref<typeof modes[number][0]>('write')
const linked = ref(true)
const editor = ref<{ sync: () => void, focus: (target?: SourcePosition) => void }>()
const titleInput = ref<HTMLTextAreaElement>()
const summaryInput = ref<HTMLTextAreaElement>()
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
const visiting = ref(false)
const checking = ref(false)
const scheduling = ref(false)
const scheduledAt = computed(() => entry.value?.draft?.scheduledAt)
const scheduleRemoved = ref(false)
const cancelling = ref(false)
const report = shallowRef<PublicationReport>()
const busy = computed(() => saving.value || uploading.value || checking.value)
const dialogOpen = computed(() => importing.value || creatingProject.value || creatingSeries.value || !!editorDialog.value || showHistory.value || comparing.value || visiting.value || !!report.value || cancelling.value)
const publishLabel = computed(() => scheduledAt.value ? '立即发布' : entry.value?.published?.withdrawn ? '重新发布' : entry.value?.published ? '更新发布' : '发布文章')
const article = computed<Article>(() => ({
  id: postId.value,
  title: form.title.replace(/\n+/g, ' ').trim(),
  date: entry.value?.published?.date ?? localDate(new Date()),
  tags: noteTags(form.tags),
  project: form.project || undefined,
  seriesId: form.seriesId || undefined,
  body: form.body,
  summary: form.summary.trim(),
}))
// 隐藏时复用上次预览，保留代码的展开与换行状态，避免每次输入都渲染正文。
const previewPost = computed<Article | undefined>(last => mode.value === 'write' ? last : article.value)
useHead(() => ({ title: entry.value ? '编辑文章' : '写文章' }))

watch(form, () => {
  error.value = ''
  retry.value = false
})
watch(locked, value => {
  if (value) {
    visiting.value = comparing.value = showHistory.value = cancelling.value = false
    report.value = undefined
  }
})
watch([form, busy, dialogOpen, locked, offline, conflict, retry], (_, __, onCleanup) => {
  if (!dirty.value || !article.value.title || offline.value || conflict.value) return
  if (locked.value || busy.value || dialogOpen.value || error.value) return
  const timer = setTimeout(() => submit({ automatic: true }), retry.value ? 15000 : 3000)
  onCleanup(() => clearTimeout(timer))
})

function connectionChanged() {
  offline.value = !navigator.onLine
  retry.value = false
  if (offline.value) persist()
}

function recover(copy: LocalDraft) {
  if (dirty.value || busy.value) return
  if (!entry.value && !copy.version) postId.value = copy.id
  version.value = entry.value ? copy.version : undefined
  resume(copy)
  if (dirty.value && version.value !== entry.value?.changedAt) conflict.value = { latest: entry.value }
  else version.value = entry.value?.changedAt
  mode.value = 'write'
}

async function inspect(intent: 'check' | 'publish' | 'schedule') {
  if (intent !== 'check' && conflict.value) {
    comparing.value = true
    return
  }
  const current = article.value
  checking.value = true
  error.value = ''
  let result: PublicationReport
  try {
    result = await checkPublication(current.body)
  } catch {
    error.value = '发布检查未完成，请稍后重试。仍可保存草稿。'
    return
  } finally {
    checking.value = false
  }
  if (locked.value || !editor.value) return
  if (current !== article.value) {
    error.value = '检查期间文章有修改，请重新检查或发布。'
    return
  }
  if (intent === 'publish' && !scheduledAt.value && !result.hasProblems) return submit({ publish: true })
  scheduling.value = intent === 'schedule'
  report.value = result
}

function editIssue(field: 'title' | 'body' | 'summary', target?: SourcePosition) {
  report.value = undefined
  mode.value = 'write'
  // 先让全文预览恢复原来的滚动位置，再聚焦要修改的地方。
  requestAnimationFrame(() => {
    if (field === 'body') editor.value?.focus(target)
    else (field === 'title' ? titleInput : summaryInput).value?.focus()
  })
}

interface Submission {
  publish?: boolean
  automatic?: boolean
  resolution?: number | 'copy'
  scheduledAt?: number
}

async function submit({ publish = false, automatic = false, resolution, scheduledAt: time }: Submission = {}) {
  if (locked.value || busy.value) return
  if (conflict.value && !resolution) {
    comparing.value = true
    return
  }
  comparing.value = false
  report.value = undefined
  error.value = ''
  if (!article.value.title || offline.value) {
    if (dirty.value) await persist()
    if (!article.value.title && (publish || time || !dirty.value)) error.value = '请先填写文章标题。'
    return
  }
  if ((publish || time) && !article.value.body.trim()) {
    error.value = '写些正文后再发布，或者先保存为草稿。'
    return
  }
  saving.value = true
  const submitted = JSON.stringify(form)
  const copy = resolution === 'copy'
  const current = copy ? { ...article.value, id: crypto.randomUUID() } : article.value
  const base = copy ? undefined : resolution ?? version.value
  try {
    const result = time
      ? await send<Entry>('admin/articles/schedule', { article: current, version: base, scheduledAt: time })
      : await send<Entry>('admin/articles', {
          article: current, publish, version: base, automatic, projectHidden: publish ? hidden.value : undefined,
        })
    if (time || publish || copy) scheduleRemoved.value = false
    else if (scheduledAt.value && !result.draft?.scheduledAt) scheduleRemoved.value = true
    entry.value = result
    version.value = result.changedAt
    postId.value = current.id
    conflict.value = undefined
    retry.value = false
    snapshot.value = submitted
    autoSaved.value = automatic
    restored.value = copy ? '已另存为新草稿' : time ? '已设置定时发布' : ''
    app.$notify(publish ? 'articles' : 'draft')
    await persist()
    if (publish && !dirty.value) {
      const visible = !managedById(result.published?.project)?.hidden
      await navigateTo(visible ? '/articles/' + current.id : '/admin', { replace: true })
    } else if (route.params.id !== current.id || route.hash.startsWith('#local-')) {
      await navigateTo('/admin/write/' + current.id, { replace: true })
    }
  } catch (e) {
    const status = (e as FetchError).status
    if (status === 409) {
      if ((publish || time) && form.project) await refreshPortfolio(true)
      try {
        const latest = await readEntry(current.id)
        if (latest?.changedAt !== base) {
          conflict.value = { latest }
          return
        }
      } catch {
        // 仍然保留原版本号，下次保存会重新核对。
      }
    }
    if ((!status || status >= 500) && dirty.value && !conflict.value) {
      retry.value = true
      await persist()
    } else error.value = saveMessage(e)
  } finally {
    saving.value = false
  }
}

function closeHistory() {
  showHistory.value = false
  if (route.query.history === '1') navigateTo(route.path, { replace: true })
}

async function loadDraft(result: Entry, message: string) {
  entry.value = result
  version.value = result.changedAt
  conflict.value = undefined
  comparing.value = retry.value = false
  Object.assign(form, fields(result.draft ?? result.published))
  if (route.params.id === 'new') navigateTo('/admin/write/' + postId.value, { replace: true })
  snapshot.value = JSON.stringify(form)
  error.value = ''
  mode.value = 'write'
  // 本机副本删除完成后，再显示成功提示并重新读取暂存列表。
  saving.value = true
  await persist()
  saving.value = false
  restored.value = message
}

function imported(result: Entry) {
  loadDraft(result, '已导入为新草稿')
  importing.value = false
}

function restoreDraft(result: Entry, message: string) {
  if (scheduledAt.value && !result.draft?.scheduledAt) scheduleRemoved.value = true
  loadDraft(result, message)
  app.$notify('draft')
  closeHistory()
}

async function cancelSchedule() {
  saving.value = true
  error.value = ''
  try {
    await send('admin/articles/' + postId.value + '/actions', { action: 'CANCEL_SCHEDULE', version: version.value }, 'POST')
    app.$notify('draft')
    const result = await readEntry(postId.value)
    if (result) await loadDraft(result, '已取消定时，草稿已保留')
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    saving.value = cancelling.value = false
  }
}

// 到期后只刷新没有本地修改的页面，避免覆盖请求期间的新输入。
const canRefresh = computed(() => !dirty.value && !busy.value && !dialogOpen.value && !conflict.value && !offline.value && !locked.value)
usePublicationRefresh(() => scheduledAt.value, async () => {
  if (!canRefresh.value) return
  const before = version.value
  const latest = await readEntry(postId.value).catch(() => undefined)
  if (!latest || latest.changedAt === before || version.value !== before || !canRefresh.value || !editor.value) return
  await loadDraft(latest, latest.draft ? '已同步草稿' : '定时发布已完成')
  if (!latest.draft) app.$notify('articles')
})

function keydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    if (!dialogOpen.value) submit()
  }
}

onMounted(() => {
  compact.addEventListener('change', singlePane)
  window.addEventListener('keydown', keydown)
  window.addEventListener('online', connectionChanged)
  window.addEventListener('offline', connectionChanged)
})
onUnmounted(() => {
  compact.removeEventListener('change', singlePane)
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('online', connectionChanged)
  window.removeEventListener('offline', connectionChanged)
})
</script>

<template>
  <div v-if="!locked && (isNew || original)" class="writer shell">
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
          <template v-else-if="dirty && localSaved">{{ localStatus }}</template>
          <template v-else-if="dirty">有未保存修改</template>
          <template v-else-if="offline">离线编辑中</template>
          <template v-else-if="restored">{{ restored }}</template>
          <template v-else-if="entry?.draft">{{ autoSaved ? '草稿已自动保存' : '草稿已保存' }}</template>
          <template v-else-if="entry?.published?.withdrawn">已撤回</template>
        </span>
      </div>
      <div class="controls">
        <div class="modes" role="group" aria-label="写作视图">
          <button v-for="[key, label, icon] in modes" :key="key" :class="key" :aria-pressed="mode === key"
            :title="key === 'preview' ? '快速预览正文' : undefined" :disabled="uploading" @click="mode = key"><component :is="icon" :size="16" />{{ label }}</button>
        </div>
        <div class="actions">
          <button class="secondary" :disabled="busy" @click="submit()">保存草稿</button>
          <button class="primary" :disabled="busy || offline" aria-describedby="publish-visibility" @click="inspect('publish')">
            <Send :size="15" />{{ publishLabel }}
          </button>
        </div>
      </div>
    </div>
    <div class="publication">
      <button class="visitor-button" title="查看电脑和手机上的文章页面" :disabled="busy" @click="visiting = true">
        <MonitorSmartphone :size="16" />访客预览
      </button>
      <button :disabled="busy" @click="inspect('check')" aria-label="发布检查">
        <LoaderCircle v-if="checking" class="spin" :size="16" /><ClipboardCheck v-else :size="16" />
        <span role="status">{{ checking ? '正在检查…' : '发布检查' }}</span>
        <small v-if="!checking && form.body && !article.summary">未填摘要</small>
      </button>
      <button v-if="!scheduledAt" :disabled="busy || offline" @click="inspect('schedule')">
        <Clock3 :size="16" />定时发布
      </button>
      <button v-if="entry" class="history-button" :disabled="busy" @click="showHistory = true">
        <History :size="16" />历史版本
      </button>
      <p id="publish-visibility" role="status" :class="{ private: hidden }">
        <template v-if="hidden"><LockKeyhole :size="14" />发布后仅自己可见，项目公开时一并展示。</template>
        <template v-else><Globe :size="14" />发布后所有访客可见</template>
      </p>
    </div>
    <div v-if="scheduledAt || scheduleRemoved" class="sync-note schedule-note" role="status">
      <template v-if="scheduledAt">
        <span><Clock3 :size="16" />{{ scheduleLabel(scheduledAt) }} 定时发布（北京时间）</span>
        <small>{{ dirty ? '尚未同步，原预约仍有效。保存改动会取消定时。' : '保存新的改动会取消定时。' }}</small>
        <button :disabled="busy || offline" @click="inspect('schedule')">修改时间</button>
        <button :disabled="busy || offline || dirty || !!conflict" @click="cancelling = true">取消定时</button>
      </template>
      <template v-else>
        <span>已保存改动，定时发布已取消。</span>
        <button :disabled="busy || offline" @click="inspect('schedule')">重新定时</button>
        <button @click="scheduleRemoved = false">知道了</button>
      </template>
    </div>
    <div v-if="conflict" class="sync-note" role="alert">
      <span>{{ conflict.latest ? '另一页面已修改这篇文章，自动保存已暂停。' : '原文章已删除，可以将当前内容另存为新草稿，也可以去回收站查找原文。' }}</span>
      <button :disabled="busy || offline" @click="comparing = true">{{ conflict.latest ? '对比修改' : '查看处理方式' }}</button>
    </div>
    <div v-else-if="dirty && (offline || retry)" class="sync-note" role="status">
      <span>{{ offline ? '已离线，' : '暂时无法连接服务器，' }}{{ article.title ? '重连后将自动保存草稿。' : '填写标题后才能同步。' }}</span>
      <button v-if="!offline" :disabled="busy" @click="submit()">立即重试</button>
    </div>
    <LocalDrafts v-if="!dirty && !busy" :key="postId" :article-id="entry ? postId : 'new'" @resume="recover" />
    <p v-if="localError && dirty" role="status" class="error-text">本机暂存不可用，离开前请保存到服务器或导出 Markdown。</p>
    <p v-if="error" role="alert" class="error-text">{{ error }}</p>

    <div class="workbench" :class="mode">
      <MarkdownEditor v-show="mode !== 'preview'" ref="editor" v-model="form.body" v-model:uploading="uploading" v-model:dialog="editorDialog"
        @scroll="scrollPreview" @error="error = $event">
        <div class="title" :data-title="form.title">
          <textarea ref="titleInput" v-model="form.title" rows="1" maxlength="120" aria-label="文章标题" placeholder="文章标题"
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
            <option v-if="form.project && !managedById(form.project)" disabled :value="form.project">原项目已删除，请重选</option>
            <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}{{ p.hidden ? '（已隐藏）' : '' }}</option>
          </select>
        </div>
        <div class="field">
          <div class="project-label">
            <label for="series">所属专栏（选填）</label>
            <button type="button" @click="creatingSeries = true"><Plus :size="15" />新建专栏</button>
          </div>
          <select id="series" v-model="form.seriesId">
            <option value="">不加入专栏</option>
            <option v-if="form.seriesId && !series.some(s => s.id === form.seriesId)" disabled :value="form.seriesId">原专栏已删除，请重选</option>
            <option v-for="item in series" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </div>
        <label class="field">标签
          <input v-model="form.tags" type="text" placeholder="多个标签用逗号分隔" maxlength="150">
        </label>
        <label class="field">摘要
          <textarea ref="summaryInput" v-model="form.summary" rows="4" maxlength="220" placeholder="用一两句话概括文章…"></textarea>
        </label>
        <p>未同步的修改在本机暂存 7 天，退出登录时清空。填写标题并停笔 3 秒后自动保存草稿，不影响已发布的内容。</p>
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
    <LazyVisitorPreview v-if="visiting" :draft="{ article }" @close="visiting = false" />
    <LazyPublishCheck v-if="report" :article="article" :report="report" :hidden="hidden" :action="publishLabel"
      :scheduling="scheduling" :scheduled-at="scheduledAt" :offline="offline"
      @close="report = undefined" @edit="editIssue" @publish="time => submit({ publish: time === undefined, scheduledAt: time })" />
    <ConfirmAction v-if="cancelling" action="取消定时" :name="form.title" :busy="saving"
      @cancel="cancelling = false" @confirm="cancelSchedule">
      将保留草稿，不再按原定时间发布。
    </ConfirmAction>
    <LazyMarkdownImport v-if="importing" :draft-id="postId" :project="form.project" :series="series" :series-id="form.seriesId" @created="imported" @close="importing = false" />
    <LazyDraftConflict v-if="comparing && conflict" :latest="conflict.latest" :working="article" :series="series"
      @close="comparing = false" @keep="submit({ resolution: $event })" @copy="submit({ resolution: 'copy' })"
      @accept="loadDraft($event, '已载入服务器版本')" />
    <LazyArticleHistory v-if="showHistory && entry" :entry="entry" :series="series" :working="article" :dirty="dirty"
      @close="closeHistory" @restored="restoreDraft" />
    <LazySeriesDialog v-if="creatingSeries" @close="creatingSeries = false" @saved="form.seriesId = $event.id; creatingSeries = false" />
    <ProjectDialog v-if="creatingProject" in-editor @saved="form.project = $event.id" @close="creatingProject = false" />
  </div>
  <div v-else-if="!locked" class="inner empty">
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
.publication { flex-wrap: wrap; gap: 4px 20px; margin: 9px 0 15px; }
.headline { gap: 12px; flex-wrap: wrap; }
.headline h1 { font: 650 clamp(28px, 3vw, 39px)/1.4 var(--serif); }
.save-state { color: var(--muted); font-size: 13px; }
.modes { padding: 4px; background: #e6eefb; border-radius: 11px; gap: 2px; }
.modes button { min-height: 36px; gap: 6px; font-size: 14px; color: var(--secondary); padding: 5px 16px; border-radius: 8px; }
.modes button[aria-pressed=true] { color: var(--accent); background: white; font-weight: 550; box-shadow: 0 2px 7px #14306413; }
.actions { justify-content: flex-end; gap: 12px; }
.error-text { margin: 0 0 18px; }
.sync-note { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 16px; padding: 12px 16px; margin-bottom: 16px; border: 1px solid #d2dff5; background: #f0f5ff; border-radius: 10px; color: var(--secondary); font-size: 14px; }
.sync-note button { color: var(--accent); font-weight: 550; padding-block: 4px; }
.schedule-note span { display: inline-flex; align-items: center; gap: 7px; color: var(--ink); font-variant-numeric: tabular-nums; }
.schedule-note svg { color: var(--accent); flex: none; }
.schedule-note small { font-size: 13px; margin-right: auto; }
.workbench { display: grid; grid-template-columns: minmax(0, 1fr) 294px; align-items: start; gap: clamp(18px, 2vw, 32px); }
.workbench.split { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.preview :deep(.prose :is(button, pre, a)) { scroll-margin-top: 82px; }
.workbench.preview { display: block; width: min(100%, var(--reading-width)); margin: 40px auto; }
.sheet, aside, .split .proof { background: #fff; border: 1px solid var(--line); border-radius: 15px; box-shadow: 0 12px 40px #234f9806; }
.title { display: grid; font-size: 27px; line-height: 1.5; font-weight: 600; }
.title::after, .title textarea { grid-area: 1 / 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.title::after { content: attr(data-title) ' '; visibility: hidden; }
.title textarea { width: 100%; padding: 0; border: 0; background: transparent; resize: none; outline: none; }
aside { padding: 23px; display: grid; gap: 17px; }
aside h2 { font-size: 18px; font-weight: 550; }
aside p { color: var(--muted); font-size: 13px; line-height: 1.9; }
.publication button { display: inline-flex; align-items: center; gap: 6px; color: var(--secondary); font-size: 14px; min-height: 34px; }
.publication button:hover, .publication .visitor-button { color: var(--accent); }
.publication small { color: #895018; font-size: 12px; padding: 1px 7px; background: #fcf0da; border-radius: 5px; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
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
  .publication { column-gap: 16px; }
  .publication button { font-size: 13px; min-height: 38px; }
  #publish-visibility { width: 100%; }
  .title { font-size: 23px; }
}
@media (max-width: 620px) {
  .writer { width: calc(100% - 28px); }
  .publication { column-gap: 12px; }
  .publication button { gap: 4px; }
  .publication:has(.history-button) small { display: none; }
  .schedule-note { padding: 10px 12px; }
  .schedule-note small { width: 100%; }
  .modes { padding: 3px; }
  .modes button { padding: 5px 9px; }
  .modes svg, .actions svg { display: none; }
  .actions { gap: 6px; }
  .actions button { padding: 9px 10px; white-space: nowrap; }
  aside { padding: 18px; }
}
@media (max-width: 365px) {
  .publication { column-gap: 9px; }
  .publication:has(.history-button) button svg { display: none; }
  .schedule-note span { font-size: 13px; }
  .modes button, .actions button { padding-inline: 7px; font-size: 13px; }
}
</style>
