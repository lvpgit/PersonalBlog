<script setup lang="ts">
import { ArrowUpRight, Clock3, Eye, FileDown, FileUp, History, PenLine, Pin, PinOff, Plus, RotateCcw, Search, Star, StarOff, Trash2, Undo2, X } from '@lucide/vue'
import { downloadMarkdown } from '~/utils/markdownFile'
import type { ArticleSummary, Entry, StudioPage, StudioStatus } from '~/utils/notebook'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '文章管理' })
const { managed: projects, managedById, statsEnabled } = usePortfolio()
const { send } = useStudio()
const { $notify } = useNuxtApp()
const tabs = { all: '全部', draft: '草稿', scheduled: '已定时', published: '已发布', withdrawn: '已撤回', trash: '回收站' }
const initial = { page: 1, status: 'all' as StudioStatus, q: '', project: '', series: '', tag: '' }
const filters = useState('studio-article-filters', () => ({ ...initial })).value
const trashId = useRoute().query.trash
if (typeof trashId === 'string') {
  Object.assign(filters, initial, { status: 'trash', q: trashId })
  onMounted(() => navigateTo('/admin', { replace: true }))
}
const { status: tab, q: search, project, series: seriesId, tag } = toRefs(filters)
const trash = computed(() => tab.value === 'trash')
const keyword = useStudioKeyword(search)
const filtered = computed(() => !!(search.value.trim() || tag.value || project.value || seriesId.value))
const importing = ref(false)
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

watch([tab, project, tag, seriesId, keyword], () => {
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

const shown = computed(() => (feed.value?.tab === tab.value ? feed.value.items : []).map(entry => {
  const { draft, published } = entry
  const post = (feed.value?.tab === 'published' || feed.value?.tab === 'withdrawn' ? published : draft || published)!
  const group = managedById(post.project)
  const collection = series.value.find(s => s.id === post.seriesId)
  const hidden = managedById(published?.project)?.hidden
  const live = published && !published.withdrawn
  const views = statsEnabled.value || published?.views ? published?.views : undefined
  const state = !published ? '草稿' : published.withdrawn ? '已撤回' : hidden ? '项目已隐藏' : '已发布'
  const date = new Date(post.purgeAt ?? entry.changedAt)
  const day = localDate(date).replaceAll('-', '.')
  const displayDate = post.purgeAt ? day + ' ' + date.toTimeString().slice(0, 5) : day
  return { ...entry, post, group, collection, live, hidden, state, views, date: date.toISOString(), displayDate }
}))

const nextPublication = computed(() => {
  const times = shown.value.flatMap(item => item.draft?.scheduledAt ? [item.draft.scheduledAt] : [])
  return times.length ? Math.min(...times) : undefined
})
usePublicationRefresh(() => nextPublication.value, async () => {
  if (loading.value || saving.value || pending.value) return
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
type Item = Entry<ArticleSummary> & { post: ArticleSummary }
const pending = ref<{ item: Item, action: keyof typeof prompts }>()
const saving = ref(false)
const message = ref('')
const failed = ref(false)

async function exportSaved(item: Item, version: 'draft' | 'published') {
  saving.value = true
  message.value = ''
  try {
    const latest = await $fetch<Entry>('/api/admin/articles/' + item.post.id)
    const article = latest[version]
    if (article && latest.changedAt === item.changedAt) return downloadMarkdown(article)
    failed.value = true
    message.value = '文章已更新，请核对后重新导出。'
    await refresh()
  } catch {
    failed.value = true
    message.value = '无法读取文章，请刷新页面后再试。'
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
  <div class="desk">
    <DeskHeading title="文章管理">
      <template #caption>
        <template v-if="feed">公开 {{ feed.counts.visible }} 篇 · 精选 {{ feed.counts.featured }} 篇 · 置顶 {{ feed.counts.pinned }} 篇</template>
      </template>
      <div class="new-actions">
        <button class="secondary" aria-label="导入 Markdown" @click="importing = true">
          <FileUp :size="17" /><span>导入<span class="format"> Markdown</span></span>
        </button>
        <NuxtLink to="/admin/write/new" class="primary"><Plus :size="18" />写文章</NuxtLink>
      </div>
    </DeskHeading>

    <LocalDrafts />
    <div ref="tools" tabindex="-1" class="tools">
      <div class="tabs" role="group" aria-label="按发布状态筛选">
        <button v-for="(label, name) in tabs" :key="name" :aria-pressed="tab === name" @click="selectTab(name)">
          <Trash2 v-if="name === 'trash'" :size="15" />
          {{ label }} <span>{{ feed?.counts[name] ?? '–' }}</span>
        </button>
      </div>
      <div class="filters" :class="{ full: series.length }">
        <label class="lookup"><Search :size="16" /><input v-model="search" maxlength="120" aria-label="搜索文章" type="search" :placeholder="series.length ? '标题、标签、项目、专栏' : '标题、标签、项目'"></label>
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
        <button v-if="filtered" class="reset" aria-label="清除筛选" title="清除筛选" @click="reset"><X :size="17" /></button>
      </div>
    </div>

    <p v-if="trash" class="retention">
      <Clock3 :size="16" /> 文章保留 30 天，恢复后仅自己可见。
    </p>
    <p v-else-if="tab === 'scheduled'" class="retention">
      <Clock3 :size="16" /> 按北京时间从早到晚排列。保存新的改动会取消定时。
    </p>
    <div class="sheets" :class="{ trash }" :aria-busy="loading">
      <div v-if="shown.length && feed" class="grid columns" :class="{ summary: filtered || pages > 1 }">
        <span class="progress" role="status">
          <span>文章<template v-if="filtered || pages > 1"> · 共 {{ feed.total }} 篇</template></span>
          <span v-if="pages > 1">第 {{ feed.page }} / {{ pages }} 页</span>
        </span>
        <span>所属项目</span><span>{{ trash ? '恢复后' : '状态' }}</span><span>{{ trash ? '清理时间' : '最后修改' }}</span><span>操作</span>
      </div>
      <article v-for="item in shown" :key="item.post.id" class="grid managed-post">
        <div class="post-info">
          <h2>
            <template v-if="item.post.purgeAt">{{ item.post.title }}</template>
            <template v-else>
              <Pin v-if="item.published?.pinned" aria-label="置顶" :size="15" />
              <Star v-if="item.published?.featured" aria-label="精选" :size="15" fill="currentColor" />
              <NuxtLink :to="'/admin/write/' + item.post.id">{{ item.post.title }}</NuxtLink>
            </template>
          </h2>
          <p v-if="item.draft?.scheduledAt" class="planned">
            <Clock3 :size="14" /> 定时发布 · {{ scheduleLabel(item.draft.scheduledAt) }} <span>北京时间</span>
          </p>
          <p v-if="item.post.purgeAt && item.published && item.post.title !== item.published.title" class="published-title">
            原发布稿 · {{ item.published.title }}
          </p>
          <div v-if="item.views != null || item.collection || item.post.tags.length" class="tags">
            <span v-if="item.views != null" class="views" :title="'发布版累计浏览 ' + item.views.toLocaleString() + ' 次'">
              <Eye :size="14" aria-hidden="true" />{{ visitCount(item.views) }} 次浏览
            </span>
            <button v-if="item.collection" class="series" @click="seriesId = item.collection.id">{{ item.collection.name }}</button>
            <button v-for="label in item.post.tags" :key="label" @click="tag = label">#{{ label }}</button>
          </div>
        </div>
        <span class="group">{{ item.group?.name || '独立笔记' }}</span>
        <div class="state" :class="{ active: item.state === '已发布', draft: !item.published }">
          <span>{{ item.state }}</span>
          <small v-if="item.draft && item.published">{{ item.draft.scheduledAt ? '已定时更新' : '有未发布修改' }}</small>
        </div>
        <time :datetime="item.date">{{ item.displayDate }}<span v-if="item.post.purgeAt"> 清理</span></time>
        <div v-if="item.post.purgeAt" class="row-actions">
          <button class="row-action emphasis" :disabled="saving" @click="apply(item, 'RESTORE')"><Undo2 :size="15" />恢复</button>
          <button class="row-action purge" :disabled="saving" @click="pending = { item, action: 'PURGE' }">彻底删除</button>
        </div>
        <div v-else class="row-actions">
          <NuxtLink v-if="item.live && !item.hidden" :to="'/articles/' + item.post.id" class="row-action" title="查看发布版" :aria-label="'查看发布版 · ' + item.post.title"><ArrowUpRight :size="18" /></NuxtLink>
          <NuxtLink :to="'/admin/write/' + item.post.id" class="row-action"><PenLine :size="15" />编辑</NuxtLink>
          <ActionMenu :label="item.post.title" :disabled="saving">
            <button v-if="item.draft?.scheduledAt" @click="pending = { item, action: 'CANCEL_SCHEDULE' }">
              <Clock3 :size="16" />取消定时
            </button>
            <button @click="navigateTo('/admin/write/' + item.post.id + '?history=1')">
              <History :size="16" />历史版本
            </button>
            <button v-if="item.draft" @click="exportSaved(item, 'draft')">
              <FileDown :size="16" />{{ item.published ? '导出草稿' : '导出 Markdown' }}
            </button>
            <button v-if="item.published" @click="exportSaved(item, 'published')">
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
    </div>
    <ArticlePager v-if="feed" :page="feed.page" :pages="pages" :select="selectPage" :busy="loading" />
    <LazyMarkdownImport v-if="importing" :series="series" @close="importing = false" @created="navigateTo('/admin/write/' + $event.draft!.id)" />
    <ConfirmAction v-if="pending" :name="pending.item.post.title" :action="prompts[pending.action][0]"
      :busy="saving" :danger="pending.action !== 'WITHDRAW' && pending.action !== 'CANCEL_SCHEDULE'" @cancel="pending = undefined" @confirm="apply(pending.item, pending.action)">
      {{ prompts[pending.action][1] }}
      <template v-if="pending.item.draft?.scheduledAt && pending.action !== 'CANCEL_SCHEDULE'">定时发布也会取消。</template>
    </ConfirmAction>
    <DeskNotice v-model="message" :error="failed" />
  </div>
</template>

<style scoped>
.desk :deep(.desk-heading > svg) { right: 302px; width: min(43%, 100% - 560px); }
.new-actions { display: flex; align-items: center; gap: 12px; white-space: nowrap; }
.tools, .filters, .lookup, .post-info h2, .tags, .state span { display: flex; align-items: center; }
.tools { scroll-margin-top: 22px; flex-wrap: wrap; justify-content: space-between; gap: 14px; margin-bottom: 17px; }
.tabs { gap: 19px; }
.tabs button { display: flex; gap: 6px; align-items: center; padding-block: 10px; }
.tabs span { font: 13px var(--mono); opacity: .8; }
.tabs [aria-pressed=true] { font-weight: 600; }
.retention { display: flex; gap: 8px; align-items: baseline; color: var(--secondary); font-size: 14px; margin: 2px 0 16px; }
.retention svg { color: var(--accent); flex: none; transform: translateY(3px); }
.filters { gap: 9px; }
.lookup, select { border: 1px solid #cfdbef; color: var(--secondary); font-size: 14px; height: 39px; background: #ffffffbf; border-radius: 9px; }
.lookup { gap: 8px; color: var(--muted); padding: 0 12px; }
.lookup:focus-within, select.selected { border-color: var(--accent); color: var(--accent); }
.lookup input { width: 176px; min-width: 0; padding: 0; outline: 0; border: none; background: transparent; color: var(--ink); }
select { padding: 0 8px; width: 113px; text-overflow: ellipsis; cursor: pointer; }
.reset { display: grid; place-items: center; color: var(--muted); width: 32px; height: 36px; }
.grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(92px, 13%) 100px 115px 150px; align-items: center; gap: 16px; padding: 16px 25px; }
.published-title { margin-top: 3px; color: var(--muted); font-size: 13px; }
.planned { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-top: 4px; color: var(--accent); font-size: 13px; font-variant-numeric: tabular-nums; }
.planned span { color: var(--muted); font-size: 12px; }
.row-action.purge { color: #aa3c35; }
.row-action.purge:hover { color: #9f271e; background: #fff1ef; }
time span { display: none; }
.columns { font-size: 13px; color: var(--muted); background: #f2f6fd; border-radius: inherit; border-bottom-left-radius: 0; border-bottom-right-radius: 0; padding-block: 13px; }
.columns span:last-child { text-align: right; padding-right: 12px; }
.progress { display: flex; gap: 16px; font-variant-numeric: tabular-nums; }
.progress > span + span { padding-left: 16px; border-left: 1px solid var(--line); }
.managed-post { border-top: 1px solid #e5ecf7; min-height: 84px; transition: background .2s; }
.managed-post:last-child { border-radius: 0 0 17px 17px; }
.managed-post:hover, .managed-post:focus-within { background: #f6faff; }
.post-info h2 { font: 560 16.5px/1.55 var(--sans); gap: 7px; }
.post-info h2 a { min-width: 0; }
.post-info h2 svg { color: #285bde; }
.post-info h2 svg[aria-label=精选] { color: #dc8a26; }
.tags { flex-wrap: wrap; gap: 0 13px; margin-top: 4px; color: var(--muted); font-size: 13px; }
.views { display: inline-flex; gap: 5px; align-items: center; font-variant-numeric: tabular-nums; }
.tags .series { color: var(--accent); }
.tags button { text-align: left; overflow-wrap: anywhere; min-width: 0; }
.group, time, .state { font-size: 13px; color: var(--muted); }
.group { font-size: 14px; color: var(--secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
time { font-family: var(--mono); letter-spacing: .02em; }
.state span { gap: 7px; }
.state span::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.state.active { color: #127261; }
.state.draft, .state small { color: #935114; }
.state small { display: block; font-size: 12px; }
@media (min-width: 961px) {
  .trash .grid { grid-template-columns: minmax(0, 1fr) minmax(92px, 13%) 100px 152px 165px; }
}
@media (max-width: 960px) {
  .tools { flex-wrap: wrap; }
  .grid { grid-template-columns: minmax(0, 1fr) 96px 92px 142px; gap: 12px; padding-inline: 18px; }
  .row-actions { gap: 1px; }
}
@media (min-width: 701px) and (max-width: 960px) {
  .trash .grid { grid-template-columns: minmax(0, 1fr) 94px 145px 152px; }
  .trash .columns > span:nth-child(2), .trash .group,
  .sheets:not(.trash) .columns > span:nth-child(4), .sheets:not(.trash) time { display: none; }
}
@media (max-width: 700px) {
  .new-actions { gap: 7px; }
  .new-actions :is(a, button) { padding: 8px 11px; gap: 5px; }
  .format { display: none; }
  .tools { gap: 13px; margin-bottom: 13px; }
  .tabs { width: 100%; gap: 8px; justify-content: space-between; padding-inline: 3px; }
  .tabs button { font-size: 14px; gap: 4px; padding: 7px 0; }
  .tabs span { font-size: 12px; }
  .filters { width: 100%; flex-wrap: wrap; gap: 8px; }
  .lookup { flex: 1 1 180px; min-width: 0; }
  .lookup input { flex: 1; font-size: 16px; }
  select { flex: 1; min-width: 0; }
  .columns { display: none; }
  .columns.summary { display: block; padding: 11px 14px; }
  .columns.summary > span:not(.progress) { display: none; }
  .progress { justify-content: space-between; }
  .progress > span + span { padding: 0; border: none; }
  .managed-post { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: 'title title title' 'project date date' 'state actions actions'; gap: 9px 12px; padding: 16px 14px 9px; }
  time span { display: inline; }
  .retention { font-size: 13px; }
  .columns:not(.summary) + .managed-post { border-top: 0; border-top-left-radius: 13px; border-top-right-radius: 13px; }
  .post-info { grid-area: title; min-width: 0; }
  .post-info h2 { font-size: 16px; }
  .tags { gap: 0 10px; }
  .group { grid-area: project; font-size: 13px; max-width: 38vw; }
  time { display: block; grid-area: date; font-size: 12px; }
  .state { grid-area: state; }
  .row-actions { grid-area: actions; justify-self: end; }
}
@media (max-width: 640px) {
  .filters.full { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .full .lookup { grid-column: 1 / -1; grid-row: 1; }
  .full:has(.reset) .lookup { margin-right: 38px; }
  .full .reset { grid-area: 1 / 3; justify-self: end; }
  .full select { width: 100%; }
}
@media (max-width: 395px) {
  .planned span { display: none; }
  .full select { padding-inline: 3px; font-size: 13px; }
  .new-actions svg { display: none; }
  .new-actions :is(a, button) { padding-inline: 9px; }
}
@media (max-width: 550px) {
  .tabs svg, .tabs span { display: none; }
}
@media (max-width: 480px) {
  .lookup { flex-basis: 100%; }
  .tabs button { font-size: 13px; }
  .managed-post { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'title title' 'project date' 'state actions'; }
  time { justify-self: end; }
}
</style>
