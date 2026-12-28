<script setup lang="ts">
import {
  ArrowLeft, ClipboardCheck, Clock3, CloudCheck, CloudOff, Columns2, Eye, FileDown, FileUp, Globe, History,
  LoaderCircle, LockKeyhole, LogOut, Maximize2, Minimize2, MonitorSmartphone, PanelRight, PenLine, Plus, Send, X,
} from '@lucide/vue'
import type { FetchError } from 'ofetch'
import type { LocalDraft } from '~/utils/localDrafts'
import { imageEdit, locatePublishedImage, locateReference, type ImageTarget, type SourcePosition } from '~/utils/markdown'
import { noteTags } from '~/utils/markdownFile'
import { checkPublication, type PublicationReport } from '~/utils/publication'
import type { Article, Entry } from '~/utils/notebook'

// 首次自动保存会给新稿分配正式网址，保持编辑器实例以保留光标和输入法状态。
definePageMeta({ layout: 'studio', middleware: 'author', key: 'writer' })
const route = useRoute()
const app = useNuxtApp()
const { send, signOut } = useStudio()
const { origin: siteOrigin } = publicSite(useRuntimeConfig().public, location.origin)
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
const linkTarget = typeof route.query.ref === 'string' && /^(articles|projects|series)\/[a-z0-9-]{1,64}$/.test(route.query.ref)
  ? route.query.ref : ''
const picture = Number(route.query.picture)
const fromPictures = Number.isSafeInteger(picture) && picture > 0
const returnTo = fromPictures ? '/admin/images?view=check'
  : linkTarget ? '/admin/links' + (route.query.back === '1' ? '?target=' + linkTarget : '') : '/admin'
const returnLabel = fromPictures ? '配图检查' : linkTarget ? '站内链接' : '文章管理'
const sourceNotice = ref('')
const pictureStart = ref<number>()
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
const exporting = ref(false)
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
const editor = ref<{
  sync: () => void, focus: (target?: SourcePosition) => void, applyEdit: (edit: ReturnType<typeof imageEdit>) => void
}>()
const titleInput = ref<HTMLTextAreaElement>()
const summaryInput = ref<HTMLTextAreaElement>()
const paper = ref<HTMLElement>()
const compact = window.matchMedia('(max-width: 1000px)')
const narrow = ref(compact.matches)
const focused = ref(false)
const settingsOpen = ref(false)
const settingsPanel = ref<HTMLDialogElement>()
const settingsButton = ref<HTMLButtonElement>()
const projectName = computed(() => managedById(form.project)?.name)
const seriesName = computed(() => series.value.find(s => s.id === form.seriesId)?.name)

function closeSettings() {
  if (narrow.value) settingsPanel.value?.close()
  settingsOpen.value = false
}

function openSettings() {
  focused.value = false
  mode.value = 'write'
  settingsOpen.value = true
  if (narrow.value) settingsPanel.value!.showModal()
}

function toggleFocus() {
  closeSettings()
  mode.value = 'write'
  focused.value = !focused.value
  if (focused.value) editor.value?.focus()
}

function singlePane() {
  closeSettings()
  narrow.value = compact.matches
  if (narrow.value && mode.value === 'split') mode.value = 'write'
}

watch(mode, value => {
  if (value !== 'write') {
    closeSettings()
    focused.value = false
  }
})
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
const editorDialog = ref<'image' | 'table' | 'link' | null>(null)
const visiting = ref(false)
const checking = ref(false)
const scheduling = ref(false)
const scheduledAt = computed(() => entry.value?.draft?.scheduledAt)
const scheduleRemoved = ref(false)
const cancelling = ref(false)
const report = shallowRef<PublicationReport>()
const busy = computed(() => saving.value || uploading.value || checking.value)
const dialogOpen = computed(() => importing.value || exporting.value || creatingProject.value || creatingSeries.value || !!editorDialog.value || showHistory.value || comparing.value || visiting.value || !!report.value || cancelling.value)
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
  sourceNotice.value = ''
  pictureStart.value = undefined
  error.value = ''
  retry.value = false
})
watch(locked, value => {
  if (value) {
    closeSettings()
    exporting.value = visiting.value = comparing.value = showHistory.value = cancelling.value = false
    report.value = originalBody.value = undefined
    repairs.length = 0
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

function checkBody(body: string) {
  return checkPublication(body, siteOrigin,
    paths => send('admin/links/check', { paths }, 'POST'),
    paths => send('admin/images/check', { paths }, 'POST'))
}

// 表单同步本机暂存。弹窗关闭前保留文本框中的原文，以便逐次写入浏览器撤销记录。
const originalBody = ref<string>()
const repairs: ReturnType<typeof imageEdit>[] = []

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
    result = await checkBody(current.body)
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

// 用最新的检查结果继续修下一张。复查失败保留原稿与已选的发布时间。
async function recheck(target?: ImageTarget, url?: string) {
  const before = report.value
  const edit = target && url ? imageEdit(target, url) : undefined
  const body = form.body
  const next = edit ? body.slice(0, edit.from) + edit.insert + body.slice(edit.to) : body
  const result = await checkBody(next)
  if (!before || report.value !== before) return
  if (edit) {
    const problem = result.pictures.problems.find(item => item.src === url)
    if (problem) return '所选图片' + problem.issue + '，请换一张或稍后重试。'
    originalBody.value ??= body
    repairs.push(edit)
    form.body = next
  }
  report.value = result
  if (edit) {
    await nextTick()
    await persist()
  }
}

async function closeReview() {
  report.value = undefined
  if (!repairs.length) return
  // 关闭模态框后编辑器才能获得焦点。按修改顺序写回，让每次替换都能用 Ctrl+Z 撤销。
  mode.value = 'write'
  await nextTick()
  for (const edit of repairs.splice(0)) editor.value?.applyEdit(edit)
  originalBody.value = undefined
}

async function publishChecked(time?: number) {
  await closeReview()
  await submit({ publish: time === undefined, scheduledAt: time })
}

async function editIssue(field: 'title' | 'body' | 'summary', target?: SourcePosition) {
  await closeReview()
  mode.value = 'write'
  focused.value = false
  if (field === 'summary') openSettings()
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

function imported(result: Entry, count: number) {
  loadDraft(result, count === 1 ? '已导入为新草稿' : `已导入 ${count} 篇草稿，正在编辑第一篇`)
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
  if (e.key === 'Escape' && !e.isComposing && !dialogOpen.value && !document.querySelector(':popover-open, dialog[open]')) {
    if (focused.value) toggleFocus()
    else if (settingsOpen.value) {
      closeSettings()
      settingsButton.value?.focus()
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    if (!dialogOpen.value) submit()
  }
}

onMounted(() => {
  if (fromPictures && entry.value) {
    const { published, publishedVersion } = entry.value
    if (!published || published.withdrawn || publishedVersion !== Number(route.query.rev)) {
      sourceNotice.value = '发布稿已变化，请返回配图检查重新核对。'
    } else {
      const target = locatePublishedImage(form.body, published.body, picture)
      if (target) {
        editIssue('body', target)
        pictureStart.value = target.target?.from
        sourceNotice.value = '已定位到' + (entry.value.draft ? '草稿' : '正文') + '第 ' + target.line + ' 行的配图。'
      } else sourceNotice.value = '当前草稿中无法确认这张配图的位置，已保留草稿，请核对后再编辑。'
    }
  } else if (linkTarget && entry.value) {
    const published = entry.value.published
    const target = published && locateReference(form.body, published.body, '/' + linkTarget, Number(route.query.at), location.origin, siteOrigin)
    if (target) editIssue('body', target)
    else sourceNotice.value = '当前稿件中找不到这处原始链接，请核对后再编辑。'
  }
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
  <div v-if="!locked && (isNew || original)" class="writer" :class="{ focused, reviewing: mode === 'preview' }">
    <header class="writer-head">
      <NuxtLink class="back" :to="returnTo" :aria-label="'返回' + returnLabel" :title="'返回' + returnLabel">
        <ArrowLeft :size="18" /><span>{{ returnLabel }}</span>
      </NuxtLink>
      <h1 class="sr-only">{{ entry ? '编辑文章' : '写文章' }}</h1>
      <div class="save-state" role="status">
        <LoaderCircle v-if="saving" class="spin" :size="16" />
        <CloudOff v-else-if="offline || conflict || retry" :size="16" />
        <CloudCheck v-else-if="!dirty && entry" :size="16" class="synced" />
        <span>
          <template v-if="saving">正在保存…</template>
          <template v-else-if="dirty && localSaved">{{ localStatus }}</template>
          <template v-else-if="dirty">有未保存修改</template>
          <template v-else-if="offline">离线编辑中</template>
          <template v-else-if="restored">{{ restored }}</template>
          <template v-else-if="entry?.draft">{{ autoSaved ? '草稿已自动保存' : '草稿已保存' }}</template>
          <template v-else-if="entry?.published?.withdrawn">已撤回</template>
          <template v-else>{{ entry ? '已发布' : '新文章' }}</template>
        </span>
      </div>
      <button class="tool-icon focus-toggle" :aria-label="focused ? '退出专注写作' : '专注写作'"
        :title="focused ? '退出专注写作 (Esc)' : '专注写作'" :aria-pressed="focused" @click="toggleFocus">
        <Minimize2 v-if="focused" :size="17" /><Maximize2 v-else :size="17" />
      </button>
      <ActionMenu label="写作">
        <button v-if="blank" :disabled="uploading" @click="importing = true">
          <FileUp :size="16" />导入 Markdown
        </button>
        <button v-else :disabled="uploading" title="下载当前内容，包含未保存的修改" @click="exporting = true">
          <FileDown :size="16" />导出 Markdown
        </button>
        <button @click="navigateTo('/')"><Globe :size="16" />查看博客</button>
        <hr>
        <button :disabled="busy" @click="async () => { error = await signOut() }"><LogOut :size="16" />退出登录</button>
      </ActionMenu>
      <div class="actions">
        <button class="secondary" :disabled="busy" aria-label="保存草稿" title="保存草稿 (Ctrl / ⌘ + S)" @click="submit()">保存<span>草稿</span></button>
        <button class="primary" :disabled="busy || offline" aria-describedby="publish-visibility" @click="inspect('publish')">
          <Send :size="15" />{{ publishLabel }}
        </button>
      </div>
    </header>
    <div class="notices">
      <p id="publish-visibility" role="status" :class="hidden ? 'private' : 'sr-only'">
        <template v-if="hidden"><LockKeyhole :size="14" />发布后仅自己可见，项目公开时一并展示。</template>
        <template v-else>发布后所有访客可见</template>
      </p>
      <div v-if="sourceNotice" class="sync-note" :class="{ located: pictureStart !== undefined }" role="status">
        <span>{{ sourceNotice }}</span>
        <button v-if="pictureStart !== undefined" :disabled="busy" @click="inspect('check')">检查并替换</button>
        <button v-if="pictureStart !== undefined" class="dismiss" aria-label="关闭定位提示" @click="sourceNotice = ''; pictureStart = undefined"><X :size="16" /></button>
        <button v-else @click="sourceNotice = ''">知道了</button>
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
    </div>

    <div class="workbench" :class="mode">
      <MarkdownEditor ref="editor" :model-value="originalBody ?? form.body" @update:model-value="form.body = $event"
        v-model:uploading="uploading" v-model:dialog="editorDialog"
        :mode="mode" @scroll="scrollPreview" @error="error = $event">
        <template #modes>
          <div class="modes" role="group" aria-label="写作视图">
            <button v-for="[key, label, icon] in modes" :key="key" :class="key" :aria-pressed="mode === key"
              :title="key === 'preview' ? '快速预览正文' : undefined" :disabled="uploading" @click="mode = key">
              <component :is="icon" :size="15" />{{ label }}
            </button>
          </div>
          <button ref="settingsButton" class="tool-icon options" aria-label="文章设置" title="文章设置" :aria-expanded="settingsOpen"
            aria-controls="article-settings" @click="settingsOpen ? closeSettings() : openSettings()">
            <PanelRight :size="17" />
          </button>
        </template>
        <div class="title" :data-title="form.title">
          <textarea ref="titleInput" v-model="form.title" rows="1" maxlength="120" aria-label="文章标题" placeholder="文章标题"
            @keydown.enter="enterBody" />
        </div>
        <button v-if="mode === 'write' && !settingsOpen && !focused" class="meta" aria-label="编辑文章信息" @click="openSettings">
          <span v-if="projectName">{{ projectName }}</span>
          <span v-if="seriesName">{{ seriesName }}</span>
          <span v-if="article.tags.length">{{ article.tags.map(t => '#' + t).join('　') }}</span>
          <span v-if="!projectName && !seriesName && !article.tags.length"><Plus :size="14" />添加项目、专栏、标签或摘要</span>
        </button>
        <template #proof>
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
        </template>
        <template #actions>
          <div class="publication">
            <button v-if="entry" :disabled="busy" aria-label="历史版本" title="历史版本" @click="showHistory = true">
              <History :size="16" /><span>历史版本</span>
            </button>
            <button v-if="!scheduledAt" :disabled="busy || offline" aria-label="定时发布" title="定时发布" @click="inspect('schedule')">
              <Clock3 :size="16" /><span>定时发布</span>
            </button>
            <button :disabled="busy" @click="inspect('check')" aria-label="发布检查" :title="form.body && !article.summary ? '发布检查 · 未填摘要' : '发布检查'">
              <LoaderCircle v-if="checking" class="spin" :size="16" /><ClipboardCheck v-else :size="16" />
              <span role="status">{{ checking ? '正在检查…' : '发布检查' }}</span>
            </button>
            <button class="visitor-button" title="查看电脑和手机上的文章页面" aria-label="访客预览" :disabled="busy" @click="visiting = true">
              <MonitorSmartphone :size="16" /><span>访客预览</span>
            </button>
          </div>
        </template>
      </MarkdownEditor>
      <component :is="narrow ? 'dialog' : 'aside'" v-show="narrow || settingsOpen" id="article-settings"
        ref="settingsPanel" class="settings" aria-labelledby="settings-label" @close="settingsOpen = false">
        <div class="settings-head">
          <h2 id="settings-label">文章设置</h2>
          <button class="tool-icon" aria-label="关闭文章设置" title="关闭文章设置" @click="closeSettings(); settingsButton?.focus()">
            <X :size="17" />
          </button>
        </div>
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
        <button v-if="narrow" class="primary" @click="closeSettings">完成</button>
      </component>
    </div>
    <LazyVisitorPreview v-if="visiting" :draft="{ article }" @close="visiting = false" />
    <LazyPublishCheck v-if="report" :article="article" :report="report" :hidden="hidden" :action="publishLabel"
      :scheduling="scheduling" :scheduled-at="scheduledAt" :offline="offline"
      :initial-picture="pictureStart" :recheck="recheck" @close="closeReview" @edit="editIssue" @publish="publishChecked" />
    <ConfirmAction v-if="cancelling" action="取消定时" :name="form.title" :busy="saving"
      @cancel="cancelling = false" @confirm="cancelSchedule">
      将保留草稿，不再按原定时间发布。
    </ConfirmAction>
    <MarkdownExport v-if="exporting" :notes="[{ note: article, label: '当前编辑内容' }]" @close="exporting = false" />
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
:global(html:has(.writer)) { scroll-padding-top: 0; }
.writer {
  --ink: #1c3045; --accent: #294660; --stamp: #193751; --pale: #e7eef4; --line: #dee6ec;
  --secondary: #42586c; --muted: #617488; --head-height: 74px;
  min-height: 100dvh; display: flex; flex-direction: column;
}
.writer-head, .save-state, .tool-icon, .actions, .modes, .modes button, .meta, .meta span,
.settings-head, .project-label, .project-label button, .publication, .publication button,
.preview-head, .preview-head span, .preview-head label, .private { display: flex; align-items: center; }
.writer-head { padding-inline: clamp(24px, 3vw, 56px); min-height: var(--head-height); background: white; }
.back { margin: 0; color: var(--ink); font-weight: 550; min-height: 38px; gap: 10px; white-space: nowrap; }
.save-state { min-width: 0; gap: 7px; color: var(--muted); line-height: 1.55; font-size: 13px; margin-right: auto; }
.save-state::before, .actions::before { content: ''; width: 1px; height: 18px; background: var(--line); margin-inline: 16px 9px; flex-shrink: 0; }
.synced { color: #147361; }
.tool-icon { flex: none; justify-content: center; color: var(--secondary); width: 34px; height: 34px; border-radius: 6px; }
.tool-icon:is(:hover, [aria-expanded=true], [aria-pressed=true]) { background: var(--pale); color: var(--accent); }
.actions { gap: 10px; }
.actions::before { margin-inline: 14px 7px; }
.actions button { white-space: nowrap; padding: 7px 15px; border-radius: 7px; min-height: 36px; font-size: 13px; }
.actions .secondary { gap: 0; }
.notices { width: min(1050px, 100% - var(--gutter) * 2); margin: 0 auto; }
.error-text, .private { margin: 4px 0 10px; }
.private { gap: 6px; color: #895018; font-size: 13px; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.sync-note { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 16px; padding: 9px 14px; margin-bottom: 12px; border: 1px solid var(--line); background: var(--paper); border-radius: 8px; color: var(--secondary); font-size: 14px; }
.sync-note button { color: var(--accent); font-weight: 600; padding-block: 4px; }
.located { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; padding: 5px 6px 5px 13px; }
.located .dismiss { color: var(--muted); display: grid; place-items: center; width: 34px; height: 34px; }
@media (max-width: 480px) {
  .located { font-size: 13px; gap: 5px; padding-left: 10px; }
}
.schedule-note span { display: inline-flex; align-items: center; gap: 7px; color: var(--ink); font-variant-numeric: tabular-nums; }
.schedule-note small { font-size: 13px; margin-right: auto; }
.workbench { display: flex; flex: 1; align-items: stretch; }
.workbench :deep(.sheet) { container: editor / inline-size; }
.modes { flex: none; gap: 2px; padding: 3px; border-radius: 7px; background: #edf2f6; }
.modes button { min-height: 29px; gap: 5px; font-size: 12px; color: var(--secondary); padding: 4px 10px; border-radius: 5px; }
.modes button[aria-pressed=true] { color: var(--accent); background: white; font-weight: 550; box-shadow: 0 1px 3px #12294217; }
.title { display: grid; font: 680 clamp(30px, 2.7vw, 41px)/1.45 var(--serif); letter-spacing: -.015em; margin-bottom: 25px; }
.title::after, .title textarea { grid-area: 1 / 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 25dvh; text-wrap: balance; }
.title::after { content: attr(data-title) ' '; visibility: hidden; overflow: hidden; }
.title textarea { width: 100%; padding: 0; border: 0; background: transparent; resize: none; outline: none; letter-spacing: inherit; }
.title textarea::placeholder { color: #8293a2; }
.meta { max-width: 100%; align-self: flex-start; margin: -10px 0 26px; min-height: 30px; text-align: left; color: var(--muted); gap: 12px; font-size: 13px; }
.meta span { display: block; min-width: 0; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.meta svg { display: inline; vertical-align: -2px; margin-right: 5px; }
.meta span + span::before { content: '·'; margin-right: 12px; }
.settings { background: #f7f9fa; color: var(--ink); padding: 19px 24px; }
aside.settings { flex: 0 0 clamp(295px, 23vw, 364px); border-left: 1px solid var(--line); overflow-y: auto; contain: size; }
.settings-head, .project-label { justify-content: space-between; gap: 5px; }
.settings h2 { font-size: 16px; font-weight: 600; }
.settings p { color: var(--muted); font-size: 13px; line-height: 1.9; margin-top: 20px; }
.field { min-width: 0; grid-template-columns: minmax(0, 1fr); margin-top: 20px; font-size: 13px; }
.field :is(select, input, textarea) { font-size: 14px; padding: 9px 10px; }
.project-label { flex-wrap: wrap; }
.project-label button { gap: 3px; color: var(--accent); padding-block: 5px; margin-block: -5px; }
.publication { gap: 15px; padding-left: 16px; border-left: 1px solid var(--line); }
.publication button { justify-content: center; gap: 6px; color: var(--secondary); font-size: 12px; min-height: 32px; white-space: nowrap; }
.publication button:hover, .publication .visitor-button { color: var(--accent); }
.reviewing .writer-head { position: sticky; top: 0; z-index: 2; }
.preview :deep(.prose :is(button, pre, a)) { scroll-margin-top: calc(var(--head-height) + 60px); }
.preview .proof { width: min(100% - 2 * var(--gutter), 760px); margin: 40px auto; }
.workbench.split { border-top: 1px solid var(--line); }
.split .title { font: 650 clamp(22px, 1.8vw, 29px)/1.55 var(--sans); }
.split .proof { display: flex; flex-direction: column; contain: size; min-width: 0; background: #fafcfd; }
.preview-head { justify-content: space-between; padding-inline: var(--margin); font-size: 13px; height: 44px; flex: none; color: var(--secondary); border-bottom: 1px solid var(--hairline); }
.preview-head span, .preview-head label { gap: 7px; }
.preview-head label { cursor: pointer; font-size: 12px; }
.preview-head input { margin: 0; width: 15px; height: 15px; accent-color: var(--accent); }
.split .proof-page { overflow: auto; padding: 28px var(--margin) 40px; }
.split :deep(.article-heading) { border-bottom: none; margin-bottom: 25px; padding-bottom: 0; }
.split :deep(.article-heading h1) { font-size: clamp(24px, 2vw, 32px); }
.split :deep(.prose) { font-size: 16px; line-height: 1.9; }
.split :deep(.folded pre > *) { max-height: none; }
.split :deep([data-fold]) { display: none; }
.focused :deep(.tool-strip), .focused :deep(.metrics) { display: none; }
@media (max-width: 1000px) {
  .modes button.split { display: none; }
  dialog.settings { width: min(440px, 100%); max-width: none; max-height: 92dvh; margin: auto auto 0; border: none; border-radius: 16px 16px 0 0; padding: 14px 20px max(18px, env(safe-area-inset-bottom)); }
  dialog.settings::backdrop { background: #152f5840; }
  .settings .primary { margin-top: 14px; width: 100%; }
  .field { margin-top: 13px; }
  .field :is(select, textarea, input) { font-size: 16px; }
  .settings p { margin-top: 14px; }
}
@container editor (max-width: 885px) {
  .modes button { padding-inline: 7px; }
  .publication { gap: 7px; padding-left: 10px; }
  .publication button { min-width: 32px; }
  .publication button:not(.visitor-button) span { display: none; }
}
@container editor (max-width: 700px) {
  .modes { margin-left: auto; }
  .modes button { padding-inline: 10px; min-height: 30px; }
  .modes button svg { display: none; }
  .options { height: 36px; width: 32px; }
  .publication { padding-left: 0; gap: 5px; border: 0; }
  .publication button { min-height: 36px; }
}
@media (max-width: 700px) {
  .writer { --head-height: 56px; }
  .writer-head { padding: 5px 12px; border-bottom: 1px solid var(--line); }
  .back { justify-content: center; width: 32px; flex: none; }
  .back span, .save-state::before, .actions::before, .actions svg, .secondary span { display: none; }
  .save-state { font-size: 12px; margin-left: 7px; gap: 5px; }
  .save-state span { line-height: 1.4; overflow-wrap: anywhere; }
  .actions { margin-left: 6px; gap: 6px; }
  .actions button { padding: 7px 10px; min-height: 35px; }
  .actions .secondary { border: 0; padding-inline: 6px; }
  .title { font-size: 24px; margin-bottom: 20px; }
  .meta { font-size: 12px; margin-bottom: 17px; gap: 8px; }
  .meta span + span::before { margin-right: 8px; }
  .schedule-note { padding: 9px 12px; margin-top: 10px; }
  .schedule-note small { width: 100%; }
  .private { padding-top: 5px; }
  .preview .proof { margin-top: 24px; }
}
@media (max-width: 375px) {
  .writer-head { padding-inline: 7px; }
  .save-state svg { display: none; }
  .actions { gap: 1px; }
  .actions .primary { padding-inline: 7px; }
}
@container editor (max-width: 350px) {
  .publication { gap: 2px; }
  .publication .visitor-button span { display: none; }
}
</style>
