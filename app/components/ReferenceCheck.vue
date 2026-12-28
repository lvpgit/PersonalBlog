<script setup lang="ts">
import { ArrowLeft, ArrowUpRight, CircleAlert, CircleCheck, CircleDashed, Globe, RefreshCw, TextCursorInput } from '@lucide/vue'
import { linkIssue, linkStates, type ReferenceReport } from '~/utils/references'
import { checkPictureUrls, pictureRows, type CheckRow, type PictureReport } from '~/utils/pictureChecks'

const { pictures = false } = defineProps<{ pictures?: boolean }>()
const { send, session } = useStudio()
const route = useRoute()
const target = computed(() => !pictures && typeof route.query.target === 'string' ? '/' + route.query.target : '')
const kind = pictures ? '配图' : '链接'
const external = ref(false)
const progress = ref('')

async function readPictures(signal: AbortSignal) {
  progress.value = ''
  const report = await $fetch<PictureReport>('/api/admin/images/references', {
    query: { external: external.value ? 1 : undefined }, signal, retry: 0,
  })
  const images = report.sources.flatMap(source => source.images)
  const uploads = images.filter(image => image.kind === 'upload')
  const states = await linkStates(uploads, paths => send('admin/images/check', { paths }, 'POST'))
  const loaded = await checkPictureUrls(images, signal, (done, total) => {
    progress.value = '浏览器已检查 ' + done + ' / ' + total + ' 个图片地址'
  })
  return { total: report.total, rows: pictureRows(report, states, loaded) }
}

async function readLinks(signal: AbortSignal) {
  const { sources, total } = await $fetch<ReferenceReport>('/api/admin/links/references', {
    query: { target: target.value || undefined }, signal, retry: 0,
  })
  const links = sources.flatMap(({ id, title, links }) => links.map(link => ({ ...link, id, title })))
  const states = await linkStates(links, paths => send('admin/links/check', { paths }, 'POST'))
  const rows = links.map(link => ({ ...link, issue: linkIssue(link.path, states[link.path]!) }))
  return { total, rows }
}

const priority = (row: CheckRow) => row.issue ? 0 : row.skipped ? 1 : 2
const { data, status, error, refresh, clear } = await useAsyncData(pictures ? 'studio-pictures' : 'studio-links', async (_, { signal }) => {
  const { total, rows }: { total: number, rows: CheckRow[] } = pictures ? await readPictures(signal) : await readLinks(signal)
  rows.sort((a, b) => priority(a) - priority(b))
  return { total, rows }
}, { lazy: true, watch: [target], getCachedData: () => undefined })
function checkExternal(include: boolean) {
  external.value = include
  return refresh({ dedupe: 'cancel' })
}
onBeforeUnmount(() => { if (pictures) clear() })
watch(error, failure => {
  if (failure?.statusCode === 401) session.value = null
})
const loading = computed(() => status.value === 'pending' || status.value === 'idle')
const scoped = computed(() => data.value?.rows ?? [])
const states = pictures ? ['需修复', '未检查', '正常'] : ['需修复', '正常']
const { search, filter, tabs, filtered } = useDeskFilter(scoped, states,
  row => row.issue ? '需修复' : row.skipped ? '未检查' : '正常',
  (row, term) => [row.title, row.path, row.label].some(text => text.toLowerCase().includes(term)))
const articles = computed(() => new Set(scoped.value.filter(row => !pictures || row.issue).map(row => row.id)).size)
const unchecked = computed(() => scoped.value.filter(row => row.skipped === '外站未检查').length)
function edit(row: CheckRow) {
  const query = pictures ? { picture: row.occurrence, rev: row.version }
    : { ref: row.path.slice(1), at: row.occurrence, back: target.value ? 1 : undefined }
  return { path: '/admin/write/' + row.id, query }
}
const size = 20
const page = ref(1)
const pages = computed(() => Math.ceil(filtered.value.length / size))
const shown = computed(() => filtered.value.slice((page.value - 1) * size, page.value * size))
if (pictures) {
  // 单次往返只记住列表位置。实际结果和外站访问选择不沿用。
  const back = useState<{ search: string, filter: string, page: number } | undefined>('picture-check-back')
  if (back.value) {
    search.value = back.value.search
    filter.value = back.value.filter
    page.value = back.value.page
    back.value = undefined
  }
  onBeforeRouteLeave(to => {
    if (to.query.picture) back.value = { search: search.value, filter: filter.value, page: page.value }
  })
}
watch([search, filter], () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count || 1) })
watch(target, () => {
  search.value = ''
  filter.value = '全部'
})
function turn(n: number) {
  page.value = n
  window.scrollTo(0, 0)
}
</script>

<template>
  <DeskCollection v-model="search" v-model:filter="filter" :title="pictures ? '配图检查' : '站内链接'"
    :kind="kind" :counts="tabs" :unavailable="status !== 'success'"
    :placeholder="pictures ? '搜索文章、图片说明或路径' : '搜索文章、链接文字或地址'">
    <template #actions>
      <NuxtLink v-if="pictures" class="return" to="/admin/images" aria-label="返回图片库"><ArrowLeft :size="15" />图片库</NuxtLink>
      <button class="primary" :disabled="loading" @click="refresh()">
        <RefreshCw :size="16" />{{ loading ? '检查中…' : '重新检查' }}
      </button>
    </template>
    <template #tools>
      <span class="scope">{{ pictures ? '只检查当前公开的文章正文' : '仅检查文章、项目和专栏链接' }}</span>
    </template>
    <template #notice>
      <div v-if="target" class="target">
        <NuxtLink to="/admin/links"><ArrowLeft :size="14" />全部链接</NuxtLink>
        <span>引用目标 <code>{{ target }}</code></span>
      </div>
      <div v-if="error" class="empty" role="alert">
        <h2>{{ kind }}检查未完成</h2>
        <p>{{ error.statusCode === 409 ? '检查期间公开内容已变化，请重新检查。' : '请检查网络连接，然后重新检查。' }}</p>
      </div>
      <p v-else-if="loading" class="empty" role="status">
        {{ progress || (pictures ? '正在核对公开文章的配图…' : '正在核对公开文章与链接目标…') }}
        <button v-if="external" class="cancel" @click="checkExternal(false)">停止外站检查</button>
      </p>
      <div v-else-if="pictures && data && scoped.length" class="summary audit">
        <p role="status">
          已检查 {{ data.total }} 篇公开文章，共 {{ scoped.length }} 处配图。
          <strong v-if="articles">{{ articles }} 篇需修复</strong>
          <span v-else-if="scoped.every(row => row.skipped)">所有配图均未检查</span>
          <span v-else>已检查的配图未发现问题</span>
        </p>
        <button v-if="unchecked" class="external" @click="checkExternal(true)" title="使用当前浏览器访问图片所在的网站">
          <Globe :size="15" />检查外站图片（{{ unchecked }} 处）
        </button>
        <span v-else-if="external">外站图片结果仅反映当前浏览器的加载情况</span>
      </div>
      <p v-else-if="data && scoped.length" class="summary" role="status">
        <template v-if="target">{{ articles }} 篇公开文章引用了此地址，共 {{ scoped.length }} 处</template>
        <template v-else>已检查 {{ data.total }} 篇公开文章，共 {{ scoped.length }} 处站内链接</template>
      </p>
    </template>
    <template v-if="data">
      <div v-if="shown.length" class="sheets collection-list references">
        <header aria-hidden="true">
          <span>来源文章</span><span>{{ pictures ? '图片说明与路径' : '链接文字与地址' }}</span>
          <span>{{ pictures ? '检查结果' : '访客访问' }}</span><span>操作</span>
        </header>
        <article v-for="item in shown" :key="item.id + item.path + ':' + item.occurrence">
          <div class="identity">
            <h2 :title="item.title">
              <NuxtLink :to="'/articles/' + item.id">{{ item.title }}<ArrowUpRight :size="14" /></NuxtLink>
            </h2>
            <span class="line">第 {{ item.line }} 行</span>
          </div>
          <div class="destination">
            <span v-if="item.label && item.label !== item.path">{{ item.label }}</span>
            <code v-if="pictures || item.issue">{{ item.path || '未填写地址' }}</code>
            <NuxtLink v-else :to="item.path"><code>{{ item.path }}</code></NuxtLink>
          </div>
          <span v-if="item.issue" class="visibility warning"><CircleAlert :size="15" />{{ item.issue }}</span>
          <span v-else-if="item.skipped" class="visibility skipped"><CircleDashed :size="15" />{{ item.skipped }}</span>
          <span v-else class="visibility visible"><CircleCheck :size="15" />{{ item.result || '正常' }}</span>
          <div class="row-actions">
            <NuxtLink class="row-action emphasis" :to="edit(item)">
              <TextCursorInput :size="15" />{{ pictures && item.issue ? '定位修复' : '定位原文' }}
            </NuxtLink>
          </div>
        </article>
      </div>
      <div v-else-if="pictures" class="empty">
        <h2>{{ data.total ? '公开文章中还没有配图' : '还没有公开文章' }}</h2>
        <p>文章发布后，可在这里检查正文图片。草稿和隐藏项目中的文章不参与检查。</p>
      </div>
      <div v-else class="empty">
        <h2>{{ target ? '暂无公开文章引用此地址' : data.total ? '公开文章中还没有站内链接' : '还没有公开文章' }}</h2>
        <p v-if="!target">发布文章后，可在这里检查正文中指向本站文章、项目和专栏的链接。</p>
      </div>
      <ArticlePager :aria-label="kind + '分页'" :page="page" :pages="pages" :select="turn" />
    </template>
  </DeskCollection>
</template>

<style scoped>
.scope, .summary, .target, .line { color: var(--muted); font-size: 13px; }
.audit, .return, .external { display: flex; align-items: center; }
.audit { justify-content: space-between; flex-wrap: wrap; gap: 4px 16px; line-height: 1.8; }
.audit strong { color: #a44c27; font-weight: 550; }
.return, .external { color: var(--accent); min-height: 34px; gap: 5px; font-size: 13px; white-space: nowrap; }
.return { margin-right: 6px; }
.cancel { color: var(--accent); min-height: 38px; margin: 6px auto; }
.return:hover, .external:hover { text-decoration: underline; text-underline-offset: 4px; }
.references .skipped { color: var(--muted); }
@container collection (max-width: 430px) {
  .return { margin-right: 0; gap: 3px; }
}
.summary { margin-bottom: 15px; }
.target, .target a { display: flex; align-items: center; gap: 6px; }
.target { gap: 16px; margin-bottom: 13px; }
.target a { white-space: nowrap; color: var(--accent); min-height: 32px; }
.target span { padding-left: 16px; border-left: 1px solid var(--line); overflow-wrap: anywhere; }
.target code { margin-left: 4px; color: var(--ink); }
code { font: 12px/1.7 var(--mono); }
.references { --tracks: minmax(0, 1fr) minmax(0, 1fr) 155px 102px; }
.references h2 { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.references a:hover { color: var(--accent); }
.references .warning { color: #a44c27; }
.line { font-size: 12px; font-variant-numeric: tabular-nums; }
.destination { min-width: 0; color: var(--secondary); font-size: 14px; overflow-wrap: anywhere; }
.destination span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-bottom: 3px; }
.destination code { color: var(--muted); }
.destination a:hover code { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
@container collection (max-width: 760px) {
  .summary, .target { padding-inline: var(--gutter); font-size: 12px; }
  .summary { border-bottom: 1px solid var(--hairline); padding-block: 4px 13px; margin: 0; }
  .target { align-items: baseline; gap: 9px; }
  .target span { padding-left: 9px; }
  .target code { display: block; margin-left: 0; }
  .references article { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'identity identity' 'destination destination' 'state actions'; }
  .identity { display: flex; align-items: baseline; gap: 12px; justify-content: space-between; }
  .line { flex: none; }
  .destination { grid-area: destination; font-size: 13px; padding-left: 12px; border-left: 2px solid var(--line); margin-block: 3px; }
  .references .visibility { grid-area: state; font-size: 12px; }
}
</style>
