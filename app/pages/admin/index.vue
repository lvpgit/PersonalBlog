<script setup lang="ts">
import {
  ArrowDown, ArrowDownWideNarrow, ArrowLeft, ArrowUp, ArrowUpRight, ArrowUpWideNarrow, CircleCheck, Clock3,
  Eye, FileDown, FilePenLine, FileUp, History, Link2, ListChecks, LockKeyhole, PenLine, Pin, PinOff, Plus, RotateCcw,
  SlidersHorizontal, Star, StarOff, Trash2, Undo2, X,
} from '@lucide/vue'
import type { MarkdownSelection } from '~/utils/markdownFile'
import type { Entry, StudioPage, StudioStatus } from '~/utils/notebook'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '文章管理' })
const { managed: projects, managedById, statsEnabled } = usePortfolio()
const { send, imageNotice } = useStudio()
const { $notify } = useNuxtApp()
const tabs = { all: '全部', draft: '草稿', scheduled: '已定时', published: '已发布', withdrawn: '已撤回', trash: '回收站' }
const sortOptions = { changed: '最后修改', old: '最早修改', views: '浏览量', published: '发布日期' }
const initial = { page: 1, sort: 'changed' as keyof typeof sortOptions, status: 'all' as StudioStatus, q: '', project: '', series: '', tag: '' }
const filters = useState('studio-article-filters', () => ({ ...initial })).value
const { trash: trashId, project: projectId, series: columnId } = useRoute().query
if (typeof trashId === 'string') {
  Object.assign(filters, initial, { status: 'trash', q: trashId })
  onMounted(() => navigateTo('/admin', { replace: true }))
} else if (typeof projectId === 'string' || typeof columnId === 'string') {
  const key = typeof projectId === 'string' ? 'project' : 'series'
  Object.assign(filters, initial, { [key]: key === 'project' ? projectId : columnId })
  watch(() => filters[key], () => navigateTo('/admin', { replace: true }), { once: true })
}
const { status: tab, q: search, project, series: seriesId, tag, sort } = toRefs(filters)
const trash = computed(() => tab.value === 'trash')
const byPublication = computed(() => sort.value === 'published' && tab.value !== 'scheduled' && !trash.value)
const keyword = useStudioKeyword(search)
const filtered = computed(() => !!(search.value.trim() || tag.value || project.value || seriesId.value))
const importing = ref(false)
const exporting = shallowRef<MarkdownSelection>()
const tools = ref<HTMLElement>()
const [{ data: feed, refresh, status }, { data: series, error: seriesError }] = await Promise.all([
  useAsyncData('studio-articles', async (_, { signal }) => {
    const query = { ...filters, q: keyword.value }
    const result = await $fetch<StudioPage>('/api/admin/articles', { query, signal })
    return { ...result, tab: query.status }
  }, { getCachedData: () => undefined }),
  useManagedSeries(),
])
if (seriesError.value) throw seriesError.value
const loading = computed(() => status.value === 'pending' || keyword.value !== search.value.trim())
const pages = computed(() => feed.value ? Math.ceil(feed.value.total / feed.value.pageSize) : 0)
watch(feed, result => {
  if (result) filters.page = result.page
}, { immediate: true })

watch([tab, project, tag, seriesId, keyword, sort], () => {
  filters.page = 1
  refresh()
})

async function selectPage(page: number) {
  filters.page = page
  await refresh()
  tools.value?.focus({ preventScroll: true })
  tools.value?.scrollIntoView({ block: 'start' })
}

function reset() {
  Object.assign(filters, initial, { status: trash.value ? 'trash' : 'all' })
}

function selectTab(name: StudioStatus) {
  if (trash.value !== (name === 'trash')) reset()
  tab.value = name
}

function dateLabel(date: Date, purge?: number) {
  const day = localDate(date)
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  const label = purge ? day : day === localDate(today) ? '今天' : day === localDate(yesterday) ? '昨天'
    : date.getFullYear() === today.getFullYear() ? day.slice(5) : day
  return label + ' ' + date.toTimeString().slice(0, 5)
}

const shown = computed(() => (feed.value?.tab === tab.value ? feed.value.items : []).map(entry => {
  const { draft, published } = entry
  const publication = tab.value === 'published' || tab.value === 'withdrawn'
  // 当修改稿移到别处，列表仍要展示、导出命中当前项目或专栏的发布稿。
  const moved = tab.value === 'all' && draft && published && (
    (project.value && project.value !== (draft.project || '_none')) ||
    (seriesId.value && seriesId.value !== (draft.seriesId || '_none')))
  const post = (publication || moved ? published : draft || published)!
  const group = managedById(post.project)
  const collection = series.value.find(s => s.id === post.seriesId)
  const hidden = managedById(published?.project)?.hidden
  const live = published && !published.withdrawn
  const views = statsEnabled.value || published?.views ? published?.views : undefined
  const state = !published ? (draft?.scheduledAt ? '已定时' : '草稿')
    : published.withdrawn ? '已撤回' : hidden ? '项目已隐藏' : '已发布'
  const date = new Date(post.purgeAt ?? entry.changedAt)
  const displayDate = dateLabel(date, post.purgeAt)
  return { ...entry, post, group, collection, live, hidden, moved, state, views, date: date.toISOString(), displayDate }
}))

const nextPublication = computed(() => {
  const times = shown.value.flatMap(item => item.draft?.scheduledAt ? [item.draft.scheduledAt] : [])
  return times.length ? Math.min(...times) : undefined
})
usePublicationRefresh(() => nextPublication.value, async () => {
  if (loading.value || saving.value || pending.value || restoring.value) return
  const before = nextPublication.value
  await refresh()
  if (nextPublication.value !== before) $notify('articles')
})

const prompts = {
  CANCEL_SCHEDULE: ['取消定时', '将保留草稿，不再按原定时间发布。'],
  WITHDRAW: ['撤回发布', '访客将无法查看这篇文章。原发布稿和未发布的修改都会保留，可以稍后重新发布。'],
  DISCARD_DRAFT: ['放弃修改', '将删除未发布的修改和草稿历史，保留已发布的版本。'],
  DELETE: ['移入回收站', '文章将停止公开。草稿、发布稿和历史版本保留 30 天，到期后自动清理。'],
  PURGE: ['彻底删除', '将永久删除这篇文章的草稿、发布稿和所有历史版本，无法恢复。图片库中的文件仍会保留。'],
} as const
const labels = {
  CANCEL_SCHEDULE: '定时发布已取消，草稿已保留。',
  PIN: '已置顶，文章将在列表中优先显示。', UNPIN: '已取消置顶。',
  FEATURE: '已设为精选，首页会优先展示。', UNFEATURE: '已取消精选。',
  WITHDRAW: '已撤回发布，原稿已保留。', DISCARD_DRAFT: '已放弃未发布的修改。',
  DELETE: '已移入回收站，30 天内可恢复。', RESTORE: '文章已恢复，仅自己可见。', PURGE: '文章已彻底删除。',
}
type Item = (typeof shown.value)[number]
const pending = ref<{ item: Item, action: keyof typeof prompts }>()
const saving = ref(false)
const message = ref('')
const failed = ref(false)

const selection = ref<string[]>([])
const selecting = ref(false)
const restoring = ref(false)
const selected = computed(() => shown.value.filter(item => selection.value.includes(item.post.id)))
const allSelected = computed(() => !!shown.value.length && selection.value.length === shown.value.length)
const filterOpen = ref(false)
const filterCount = computed(() => [project.value, seriesId.value, tag.value].filter(Boolean).length)


function clearSelection() {
  selection.value = []
  selecting.value = false
  restoring.value = false
}
watch([feed, tab, project, seriesId, tag, search, sort], clearSelection)
function toggleAll() {
  selection.value = allSelected.value ? [] : shown.value.map(item => item.post.id)
}

async function restoreSelected() {
  saving.value = true
  const results = await Promise.allSettled(selected.value.map(item =>
    send('admin/articles/' + item.post.id + '/actions', { action: 'RESTORE', version: item.changedAt }, 'POST')))
  const count = results.filter(result => result.status === 'fulfilled').length
  if (count) $notify('articles')
  clearSelection()
  await refresh()
  saving.value = false
  failed.value = count !== results.length
  message.value = failed.value ? `已恢复 ${count} 篇，另有 ${results.length - count} 篇未恢复，请核对后重试。` : `已恢复 ${count} 篇文章，仅自己可见。`
}

function imported(entry: Entry, count: number) {
  importing.value = false
  if (count === 1) return navigateTo('/admin/write/' + entry.draft!.id)
  const showingDrafts = tab.value === 'draft' && !filtered.value && sort.value === 'changed'
  Object.assign(filters, initial, { status: 'draft' })
  if (showingDrafts) refresh()
  failed.value = false
  message.value = `已导入 ${count} 篇草稿。` + imageNotice.value
  imageNotice.value = ''
}

async function exportSaved(items: Item[], version?: 'draft' | 'published') {
  saving.value = true
  message.value = ''
  try {
    const notes = await Promise.all(items.map(async (item) => {
      const latest = await $fetch<Entry>('/api/admin/articles/' + item.post.id)
      const key = version ?? (item.post === item.draft ? 'draft' : 'published')
      const note = latest[key]
      if (!note || latest.changedAt !== item.changedAt) throw new Error('stale')
      return { note, label: key === 'draft' ? '草稿' : note.withdrawn ? '已撤回' : '发布稿' }
    }))
    exporting.value = { notes, batch: !version }
  } catch (e) {
    failed.value = true
    message.value = e instanceof Error && e.message === 'stale' ? '文章已更新，请核对后重新导出。' : '导出未完成，请刷新页面后再试。'
    await refresh()
  } finally {
    saving.value = false
  }
}

async function apply(item: Item, action: keyof typeof labels) {
  const id = item.post.id
  saving.value = true
  message.value = ''
  try {
    await send('admin/articles/' + id + '/actions', { action, version: item.changedAt }, 'POST')
    $notify('articles')
    await refresh()
    failed.value = false
    message.value = labels[action]
  } catch (e) {
    failed.value = true
    message.value = saveMessage(e)
    if ((e as { status?: number }).status === 409) await refresh()
  } finally {
    saving.value = false
    pending.value = undefined
  }
}
</script>

<template>
  <div class="articles">
    <div class="article-head">
      <DeskSearch v-model="search" title="文章管理" label="搜索文章"
        :placeholder="series.length ? '搜索文章、项目、标签、专栏' : '搜索文章、项目、标签'" />
      <div class="heading-row">
        <h1>文章管理</h1>
        <button class="secondary" aria-label="导入 Markdown" @click="importing = true">
          <FileUp :size="16" /><span>导入<span class="format"> Markdown</span></span>
        </button>
        <NuxtLink to="/admin/write/new" class="primary"><Plus :size="18" />写文章</NuxtLink>
      </div>
      <div class="drafts"><LocalDrafts /></div>
      <div class="tools">
        <div ref="tools" tabindex="-1" class="tabs" role="group" aria-label="按发布状态筛选">
          <button v-for="(label, name) in tabs" :key="name" :aria-pressed="tab === name"
            :title="name === 'draft' ? '包含已定时的稿件和未发布的修改' : undefined" @click="selectTab(name)">
            <Trash2 v-if="name === 'trash'" :size="14" />
            {{ label }} <span v-if="!filtered || tab === name">{{ filtered ? feed?.total : feed?.counts[name] ?? '–' }}</span>
          </button>
        </div>
        <div class="switches">
          <button class="tool" aria-label="筛选文章" :aria-expanded="filterOpen" aria-controls="article-filters"
            :class="{ active: filterCount }" title="按项目、专栏、标签筛选" @click="filterOpen = !filterOpen">
            <SlidersHorizontal :size="16" /><span>筛选</span><b v-if="filterCount">{{ filterCount }}</b>
          </button>
          <label v-if="tab !== 'scheduled'" class="tool sort" :title="'排序 · ' + sortOptions[sort]">
            <ArrowUpWideNarrow v-if="sort === 'old'" :size="16" /><ArrowDownWideNarrow v-else :size="16" />
            <span>{{ sortOptions[sort] }}</span>
            <select v-model="sort" aria-label="文章排序">
              <option value="changed">最近修改优先</option>
              <option value="old">最早修改优先</option>
              <option value="views">浏览量从高到低</option>
              <option value="published">发布日期从新到旧</option>
            </select>
          </label>
          <button class="tool multi" :disabled="loading || saving || !shown.length" title="批量选择" aria-label="批量选择" :aria-pressed="selecting || !!selection.length"
            @click="selecting || selection.length ? clearSelection() : selecting = true"><ListChecks :size="17" /></button>
        </div>
      </div>
      <div class="filters" :class="{ expanded: filterOpen }">
        <div v-show="filterOpen" id="article-filters" class="criteria">
          <select v-model="project" aria-label="按项目筛选" :class="{ selected: project }">
            <option value="">全部项目</option>
            <option value="_none">独立笔记</option>
            <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <select v-if="series.length" v-model="seriesId" aria-label="按专栏筛选" :class="{ selected: seriesId }">
            <option value="">全部专栏</option>
            <option value="_none">未加入专栏</option>
            <option v-for="s in series" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
          <select v-model="tag" aria-label="按标签筛选" :class="{ selected: tag }">
            <option value="">全部标签</option>
            <option v-if="tag && !feed?.tags.includes(tag)" :value="tag">{{ tag }}</option>
            <option v-for="label in feed?.tags" :key="label" :value="label">{{ label }}</option>
          </select>
        </div>
        <template v-if="!filterOpen">
          <button v-if="project" class="chip" @click="project = ''">{{ managedById(project)?.name ?? (project === '_none' ? '独立笔记' : '项目已删除') }}<X :size="13" /></button>
          <button v-if="seriesId" class="chip" @click="seriesId = ''">{{ series.find(s => s.id === seriesId)?.name ?? (seriesId === '_none' ? '未加入专栏' : '专栏已删除') }}<X :size="13" /></button>
          <button v-if="tag" class="chip" @click="tag = ''">#{{ tag }}<X :size="13" /></button>
        </template>
        <button v-if="filtered" class="reset" aria-label="清除筛选" @click="reset">清除筛选</button>
        <NuxtLink v-if="project && project !== '_none'" class="origin" to="/admin/projects"><ArrowLeft :size="14" />返回项目管理</NuxtLink>
        <NuxtLink v-else-if="seriesId && seriesId !== '_none'" class="origin" to="/admin/series"><ArrowLeft :size="14" />返回专栏管理</NuxtLink>
      </div>
    </div>

    <div class="records">
      <p v-if="trash" class="retention">
        <Clock3 :size="16" /> 文章保留 30 天，恢复后仅自己可见。
      </p>
      <p v-else-if="tab === 'scheduled'" class="retention">
        <Clock3 :size="16" /> 按北京时间从早到晚排列。保存新的改动会取消定时。
      </p>
      <div v-if="selection.length || selecting" class="batch">
        <label><input type="checkbox" :checked="allSelected" :indeterminate="!!selection.length && !allSelected" :disabled="saving || loading"
          @change="toggleAll"> 本页全选</label>
        <span role="status">已选 {{ selection.length }} 篇</span>
        <span v-if="!trash" class="hint">按列表所示版本导出</span>
        <button class="primary" :disabled="saving || loading || !selection.length"
          :title="trash ? '恢复选中的文章' : '按当前列表版本导出 Markdown 压缩包'"
          @click="trash ? restoring = true : exportSaved(selected)">
          <Undo2 v-if="trash" :size="15" /><FileDown v-else :size="15" />{{ trash ? '批量恢复' : '批量导出' }}
        </button>
        <button class="cancel" aria-label="取消选择" :disabled="saving" @click="clearSelection"><X :size="17" /></button>
      </div>
      <div class="sheets" :class="{ trash, selecting: selecting || selection.length }" :aria-busy="loading">
        <div v-if="shown.length && feed" class="grid columns" :class="{ summary: filtered || pages > 1 }">
          <input type="checkbox" aria-label="全选本页文章" :checked="allSelected" :indeterminate="!!selection.length && !allSelected"
            :disabled="saving || loading" @change="toggleAll">
          <span class="progress" role="status">
            <span>文章标题<template v-if="filtered || pages > 1"> · 共 {{ feed.total }} 篇</template></span>
            <span v-if="pages > 1">第 {{ feed.page }} / {{ pages }} 页</span>
          </span>
          <span class="group">所属项目</span><span class="status-label">{{ trash ? '恢复后' : '状态' }}</span>
          <button v-if="!trash" class="hits" :disabled="tab === 'scheduled'" @click="sort = 'views'">
            浏览量 <ArrowDown v-if="sort === 'views' && tab !== 'scheduled'" :size="13" />
          </button>
          <button class="time-label" :disabled="trash || tab === 'scheduled' || byPublication" @click="sort = sort === 'changed' ? 'old' : 'changed'">
            {{ trash ? '清理时间' : byPublication ? '发布日期' : '最后修改' }}
            <component :is="sort === 'old' ? ArrowUp : ArrowDown" v-if="!trash && tab !== 'scheduled' && sort !== 'views'" :size="13" />
          </button>
          <span class="operations">操作</span>
        </div>
        <article v-for="item in shown" :key="item.post.id" class="grid managed-post" :class="{ checked: selection.includes(item.post.id) }">
          <input v-model="selection" type="checkbox" :aria-label="'选择文章 · ' + item.post.title" :value="item.post.id" :disabled="saving || loading">
          <div class="post-info">
            <h2>
              <template v-if="item.post.purgeAt">{{ item.post.title }}</template>
              <template v-else>
                <Pin v-if="item.published?.pinned" aria-label="置顶" :size="15" />
                <Star v-if="item.published?.featured" aria-label="精选" :size="15" fill="currentColor" />
                <NuxtLink :to="'/admin/write/' + item.post.id">{{ item.post.title }}</NuxtLink>
              </template>
            </h2>
            <p v-if="item.post.purgeAt && item.published && item.post.title !== item.published.title" class="published-title">
              原发布稿 · {{ item.published.title }}
            </p>
            <p v-if="item.moved" class="published-title">匹配发布稿 · 草稿归属已变更</p>
            <div v-if="item.collection || item.post.tags.length" class="tags">
              <button v-if="item.collection" class="series" @click="seriesId = item.collection.id">{{ item.collection.name }}</button>
              <button v-for="label in item.post.tags" :key="label" @click="tag = label">#{{ label }}</button>
            </div>
          </div>
          <button class="group" :title="item.group?.name" @click="project = item.post.project || '_none'">{{ item.group?.name || '独立笔记' }}</button>
          <div class="state" :class="{ active: item.state === '已发布', timed: item.draft?.scheduledAt }">
            <span>
              <CircleCheck v-if="item.state === '已发布'" :size="14" />
              <Clock3 v-else-if="item.state === '已定时'" :size="14" />
              <Undo2 v-else-if="item.state === '已撤回'" :size="14" />
              <LockKeyhole v-else-if="item.hidden" :size="14" />
              <FilePenLine v-else :size="14" />
              {{ item.state }}
            </span>
            <small v-if="item.draft?.scheduledAt" class="planned" :title="scheduleLabel(item.draft.scheduledAt) + ' 北京时间'">
              <span class="sr-only">定时发布 · 北京时间</span>{{ item.published ? '定时更新 ' : '' }}{{ scheduleLabel(item.draft.scheduledAt).slice(5) }}
            </small>
            <small v-else-if="item.draft && item.published">有未发布修改</small>
          </div>
          <span v-if="!trash" class="hits">
            <span v-if="item.views != null" class="views" :title="'发布版累计浏览 ' + item.views.toLocaleString() + ' 次'">
              <Eye :size="13" aria-hidden="true" />{{ visitCount(item.views) }}<span class="sr-only"> 次浏览</span>
            </span>
            <template v-else>—</template>
          </span>
          <time v-if="!byPublication" :datetime="item.date" :title="new Date(item.date).toLocaleString()">{{ item.displayDate }}<span v-if="item.post.purgeAt"> 清理</span></time>
          <time v-else-if="item.published" :datetime="item.published.date">{{ item.published.date }}<span> 发布</span></time>
          <span v-else class="unpublished" aria-label="尚未发布">—</span>
          <div v-if="item.post.purgeAt" class="row-actions">
            <button class="row-action emphasis" :disabled="saving" @click="apply(item, 'RESTORE')"><Undo2 :size="15" />恢复</button>
            <button class="row-action purge" :disabled="saving" @click="pending = { item, action: 'PURGE' }">彻底删除</button>
          </div>
          <div v-else class="row-actions">
            <NuxtLink v-if="item.live && !item.hidden" :to="'/articles/' + item.post.id" class="row-action" title="查看发布版" :aria-label="'查看发布版 · ' + item.post.title"><ArrowUpRight :size="18" /></NuxtLink>
            <NuxtLink :to="'/admin/write/' + item.post.id" class="row-action" aria-label="编辑" title="编辑"><PenLine :size="16" /></NuxtLink>
            <ActionMenu :label="item.post.title" :disabled="saving">
              <button v-if="item.live && !item.hidden" class="mobile-view" @click="navigateTo('/articles/' + item.post.id)">
                <ArrowUpRight :size="16" />查看发布版
              </button>
              <button v-if="item.draft?.scheduledAt" @click="pending = { item, action: 'CANCEL_SCHEDULE' }">
                <Clock3 :size="16" />取消定时
              </button>
              <button @click="navigateTo('/admin/write/' + item.post.id + '?history=1')">
                <History :size="16" />历史版本
              </button>
              <button @click="navigateTo('/admin/links?target=articles/' + item.post.id)">
                <Link2 :size="16" />查看引用
              </button>
              <button v-if="item.draft" @click="exportSaved([item], 'draft')">
                <FileDown :size="16" />{{ item.published ? '导出草稿' : '导出 Markdown' }}
              </button>
              <button v-if="item.published" @click="exportSaved([item], 'published')">
                <FileDown :size="16" />{{ !item.draft ? '导出 Markdown' : item.live ? '导出发布版' : '导出已撤回稿' }}
              </button>
              <template v-if="item.live">
                <button @click="apply(item, item.published?.pinned ? 'UNPIN' : 'PIN')">
                  <PinOff v-if="item.published?.pinned" :size="16" /><Pin v-else :size="16" />{{ item.published?.pinned ? '取消置顶' : '置顶文章' }}
                </button>
                <button @click="apply(item, item.published?.featured ? 'UNFEATURE' : 'FEATURE')">
                  <StarOff v-if="item.published?.featured" :size="16" /><Star v-else :size="16" />{{ item.published?.featured ? '取消精选' : '设为精选' }}
                </button>
                <hr>
                <button @click="pending = { item, action: 'WITHDRAW' }"><Undo2 :size="16" />撤回发布</button>
              </template>
              <button v-if="item.draft && item.published" @click="pending = { item, action: 'DISCARD_DRAFT' }"><RotateCcw :size="16" />放弃修改</button>
              <button class="danger" @click="pending = { item, action: 'DELETE' }"><Trash2 :size="16" />移入回收站</button>
            </ActionMenu>
          </div>
        </article>
        <div v-if="status === 'error'" class="empty" role="alert">
          <p>暂时无法加载文章。</p>
          <button class="text-link" @click="refresh()">重新加载</button>
        </div>
        <div v-else-if="!shown.length && status === 'pending'" class="empty" role="status">正在加载文章…</div>
        <div v-else-if="!shown.length" class="empty">
          <p>{{ filtered ? '没有匹配的文章。' : trash ? '回收站是空的。' : tab === 'all' ? '写下第一篇开发手记。' : '这里还没有' + tabs[tab] + '文章。' }}</p>
          <button v-if="filtered" class="text-link" @click="reset">清除筛选</button>
          <button v-else-if="trash" class="text-link" @click="selectTab('all')">返回全部文章</button>
          <NuxtLink v-else class="text-link" to="/admin/write/new">写一篇文章</NuxtLink>
        </div>
        <footer v-if="feed && shown.length" class="totals">
          <span>共 {{ feed.total }} 篇文章</span>
          <span v-if="!trash && !filtered">公开 {{ feed.counts.visible }} 篇 · 精选 {{ feed.counts.featured }} 篇 · 置顶 {{ feed.counts.pinned }} 篇</span>
        </footer>
      </div>
      <ArticlePager v-if="feed" :page="feed.page" :pages="pages" :select="selectPage" :busy="loading" />
    </div>
    <ConfirmAction v-if="restoring" action="批量恢复" :name="'已选 ' + selection.length + ' 篇文章'" :busy="saving"
      @cancel="restoring = false" @confirm="restoreSelected">
      恢复后仅自己可见，原发布稿需要重新发布。
    </ConfirmAction>
    <LazyMarkdownExport v-if="exporting" v-bind="exporting" @downloaded="exporting.batch && clearSelection()" @close="exporting = undefined" />
    <LazyMarkdownImport v-if="importing" :series="series" @close="importing = false" @created="imported" />
    <ConfirmAction v-if="pending" :name="pending.item.post.title" :action="prompts[pending.action][0]"
      :impact="pending.item.live && !pending.item.hidden
        && (pending.action === 'WITHDRAW' || pending.action === 'DELETE') ? { path: '/articles/' + pending.item.post.id } : undefined"
      :busy="saving" :danger="pending.action !== 'WITHDRAW' && pending.action !== 'CANCEL_SCHEDULE'" @cancel="pending = undefined" @confirm="apply(pending.item, pending.action)">
      {{ prompts[pending.action][1] }}
      <template v-if="pending.item.draft?.scheduledAt && pending.action !== 'CANCEL_SCHEDULE'">定时发布也会取消。</template>
    </ConfirmAction>
    <DeskNotice v-model="message" :error="failed" />
  </div>
</template>

<style scoped>
.articles { position: relative; container: articles / inline-size; padding-bottom: 60px; }
.article-head, .records { width: min(var(--desk-width), 100% - var(--gutter) * 2); margin: auto; }
.article-head {
  display: grid; align-items: center; grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'crumb lookup' 'heading heading' 'drafts drafts' 'tabs switches' 'filters filters';
}
.heading-row, .tabs button, .switches, .tool, .criteria, .filters, .chip, .retention, .batch, .batch label, .totals { display: flex; align-items: center; }
.criteria .selected { border-color: var(--accent); background: white; }
.heading-row { grid-area: heading; gap: 10px; padding: 35px 0 27px; }
.heading-row h1 { font-size: 27px; font-weight: 650; letter-spacing: -.025em; margin-right: auto; }
.heading-row :is(.primary, .secondary) { min-height: 38px; padding: 7px 15px; border-radius: 8px; font-size: 13px; gap: 7px; }
.drafts { grid-area: drafts; }
.tools { display: contents; }
.tabs { scroll-margin-top: 16px; grid-area: tabs; gap: clamp(13px, 2cqi, 25px); }
.tabs button { gap: 6px; padding: 11px 0; font-size: 14px; }
.tabs span { font-size: 12px; font-variant-numeric: tabular-nums; }
.tabs [aria-pressed=true] { font-weight: 600; }
.switches { grid-area: switches; gap: 8px; justify-self: end; }
.tool, .criteria select { min-height: 33px; border: 1px solid var(--line); background: white; padding: 0 10px; border-radius: 7px; color: var(--secondary); font-size: 13px; }
.tool { gap: 7px; position: relative; justify-content: center; }
.tool:hover, .tool.active, .tool[aria-pressed=true], .tool[aria-expanded=true] { color: var(--accent); background: var(--pale); }
.tool b { font-weight: 600; }
.sort select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.sort:focus-within { outline: 2px solid var(--accent); outline-offset: 3px; }
.multi, .menu .mobile-view { display: none; }
.filters { grid-area: filters; flex-wrap: wrap; gap: 9px; font-size: 13px; min-width: 0; }
.filters:is(.expanded, :has(.reset)) { margin-top: 14px; }
.criteria { gap: 8px; max-width: 100%; }
.criteria select { width: 148px; min-width: 0; text-overflow: ellipsis; cursor: pointer; }
.chip { gap: 7px; min-width: 0; word-break: break-word; padding: 4px 10px; background: var(--pale); border-radius: 6px; color: var(--accent); }
.origin { display: inline-flex; gap: 5px; align-items: center; margin-left: auto; min-height: 32px; color: var(--secondary); }
.origin:hover { color: var(--accent); }
.reset { min-height: 32px; color: var(--accent); }
.records { margin-top: 16px; }
.retention { gap: 7px; color: var(--secondary); font-size: 13px; margin-bottom: 15px; }
.retention svg { color: var(--accent); }
.batch { position: sticky; top: 8px; z-index: 2; border: 1px solid var(--line); background: var(--pale); border-radius: 9px; gap: 16px; padding: 8px 14px; font-size: 13px; color: var(--accent); margin-bottom: 12px; }
.batch label { gap: 7px; cursor: pointer; }
.batch .hint { color: var(--secondary); font-size: 12px; }
.batch .primary { margin-left: auto; padding: 5px 12px; min-height: 32px; font-size: 13px; }
.cancel { padding: 7px; }
input[type=checkbox] { margin: 0; width: 15px; height: 15px; accent-color: var(--accent); cursor: pointer; }
@media (forced-colors: none) {
  input[type=checkbox]:not(:checked, :indeterminate) { appearance: none; border: 1px solid #adb6c3; border-radius: 4px; background: white; }
  input[type=checkbox]:hover { border-color: var(--accent); }
}
.grid {
  display: grid; align-items: center; gap: 16px; padding: 15px 20px;
  grid-template-columns: 18px minmax(0, 1fr) 13% 13% 8% 13% 108px;
}
.trash .grid { grid-template-columns: 18px minmax(0, 1fr) 13% 13% 154px 146px; }
.columns { color: var(--muted); font-size: 12px; padding-block: 11px; background: var(--paper); border-radius: 11px 11px 0 0; }
.columns button { display: flex; align-items: center; gap: 5px; }
.columns button:disabled { opacity: 1; }
.operations { text-align: right; padding-right: 14px; }
.progress { display: flex; gap: 10px; flex-wrap: wrap; font-variant-numeric: tabular-nums; }
.managed-post { border-top: 1px solid var(--hairline); min-height: 79px; }
.managed-post:last-of-type { border-radius: 0 0 12px 12px; }
.managed-post:hover, .managed-post:focus-within { background: var(--paper); }
.managed-post.checked { background: var(--pale); }
.post-info, .state, .group { min-width: 0; }
.post-info h2, .state > span, .views { display: flex; align-items: center; gap: 6px; }
.post-info h2 { font-size: 15px; font-weight: 590; line-height: 1.55; }
.post-info h2 a { min-width: 0; }
.post-info h2 svg { color: var(--accent); }
.post-info h2 svg[aria-label=精选] { color: #ce831d; }
.tags { display: flex; flex-wrap: wrap; gap: 0 11px; font-size: 12px; margin-top: 4px; color: var(--muted); }
.tags button { min-width: 0; overflow-wrap: anywhere; text-align: left; }
.tags .series { color: var(--accent); }
.published-title { margin-top: 3px; color: var(--secondary); font-size: 13px; }
.managed-post :is(.group, .state, time, .hits, .unpublished) { font-size: 13px; font-variant-numeric: tabular-nums; color: var(--secondary); }
.group { text-align: left; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
.managed-post .group:hover { color: var(--accent); }
.managed-post .active { color: #106c59; }
.state small { display: block; font-size: 12px; color: #965315; line-height: 1.5; }
.state.timed:not(.active) { color: #965315; }
.views svg, time span { display: none; }
.managed-post .row-actions { gap: 2px; }
.row-actions .row-action { padding-inline: 8px; }
.row-action.purge { color: #aa3c35; }
.row-action.purge:hover { color: #9f271e; background: #fff1ef; }
.totals { color: var(--muted); font-size: 12px; justify-content: space-between; gap: 10px; padding: 11px 20px; border-top: 1px solid var(--line); }
@media (max-width: 1000px) {
  .batch { top: 64px; }
  .heading-row { padding-top: 22px; }
  .article-head { grid-template-areas: 'heading heading' 'drafts drafts' 'tabs tabs' 'lookup switches' 'filters filters'; }
  .article-head :deep(.lookup) { margin-top: 14px; }
  .switches { margin: 14px 0 0 10px; }
}
@container articles (max-width: 1100px) {
  .grid { gap: 10px; padding-inline: 16px; grid-template-columns: 16px minmax(0, 1fr) 12% 105px 65px 106px 100px; }
  .trash .grid { grid-template-columns: 16px minmax(0, 1fr) 11% 98px 144px 142px; }
  .managed-post time { font-size: 12px; }
  .row-actions .row-action { padding-inline: 6px; }
}
@container articles (max-width: 910px) {
  .grid { grid-template-columns: 16px minmax(0, 1fr) 11% 92px 56px 95px 96px; }
  .trash .grid { grid-template-columns: 16px minmax(0, 1fr) 11% 78px 100px 136px; }
  .tabs { gap: 14px; }
  .tabs button { font-size: 13px; gap: 4px; }
  .heading-row h1 { font-size: 24px; }
}
@container articles (max-width: 760px) {
  .article-head, .records { width: 100%; }
  .article-head { padding-inline: var(--gutter); }
  .heading-row { padding: 19px 0 9px; }
  .heading-row h1 { font-size: 22px; }
  .heading-row .primary, .heading-row .format { display: none; }
  .heading-row .secondary { border: none; padding: 4px 0 4px 10px; color: var(--secondary); }
  .tabs { gap: 6px; justify-content: space-between; flex-wrap: nowrap; }
  .tabs button { font-size: 13px; padding: 10px 0; }
  .tabs span { font-size: 11px; }
  .switches { gap: 1px; margin-right: -6px; margin-left: 5px; }
  .menu .mobile-view { display: flex; }
  .tool { display: flex; width: 36px; height: 38px; padding: 0; border: none; }
  .tool > span { display: none; }
  .tool b { position: absolute; top: 1px; right: 2px; font-size: 10px; }
  .criteria { width: 100%; }
  .criteria select { flex: 1; padding-inline: 4px; }
  .records { margin-top: 13px; }
  .batch, .retention { margin-inline: var(--gutter); }
  .batch { padding: 7px 8px; gap: 7px; font-size: 12px; flex-wrap: wrap; }
  .batch .primary { padding-inline: 9px; font-size: 12px; }
  .batch .primary svg { display: none; }
  .batch .hint { order: 1; width: 100%; }
  .studio .sheets { border-radius: 0; border-inline: none; }
  .columns, .grid .hits, .unpublished { display: none; }
  .columns.summary { display: block; padding: 9px var(--gutter); border-radius: 0; }
  .grid.columns > :not(.progress) { display: none; }
  .progress { justify-content: space-between; }
  .grid.managed-post {
    padding: 14px var(--gutter); min-height: 0; gap: 7px 10px;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'title title actions' 'project tags hits' 'state state date';
  }
  .columns:not(.summary) + article { border-top: 0; }
  .managed-post > input { display: none; }
  .selecting .managed-post { grid-template-columns: 16px auto minmax(0, 1fr) auto; grid-template-areas: 'check title title title' 'check project tags hits' 'check state state date'; }
  .selecting input { display: block; grid-area: check; }
  .post-info { grid-area: title; }
  .sheets:not(.trash) .post-info { display: contents; }
  .sheets:not(.trash) .post-info h2 { grid-area: title; }
  .sheets:not(.trash) .tags { grid-area: tags; margin: 0; min-width: 0; gap: 0 9px; }
  .sheets:not(.trash) .managed-post .group { max-width: min(28vw, 11em); }
  .post-info h2 { font-size: 15px; }
  .tags { margin-top: 4px; }
  .managed-post .group { grid-area: project; font-size: 12px; color: var(--muted); }
  .managed-post .hits:has(.views) { grid-area: hits; display: flex; justify-content: end; font-size: 12px; color: var(--muted); }
  .views svg { display: block; }
  .managed-post .state { grid-area: state; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; font-size: 12px; }
  .managed-post time { grid-area: date; justify-self: end; color: var(--muted); }
  .managed-post .row-actions { grid-area: actions; align-self: start; margin: -7px -8px -6px 0; }
  .managed-post .row-actions .row-action { min-height: 36px; }
  .managed-post .row-action[title="查看发布版"], .selecting .row-actions { display: none; }
  .trash .managed-post { grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: 'title title title' 'project state state' 'date actions actions'; }
  time span { display: inline; }
  .trash .row-actions { align-self: center; }
  .trash.selecting .managed-post { grid-template-columns: 16px minmax(0, 1fr) auto; grid-template-areas: 'check title title' 'check project state' 'check date date'; }
  .totals { padding-inline: var(--gutter); flex-wrap: wrap; }
}
@container articles (max-width: 550px) {
  .tabs svg, .tabs button:nth-child(n+5) span { display: none; }
}
@container articles (max-width: 389px) {
  .tabs button:nth-child(n+3) span { display: none; }
  .tabs { gap: 4px; }
  .heading-row h1 { font-size: 21px; }
  .trash time span { display: block; }
}
@container articles (max-width: 355px) {
  .tabs span { display: none; }
  .tabs button { font-size: 12px; }
  .batch { margin-inline: 8px; }
}
</style>
