<script setup lang="ts">
import { ArrowUpRight, BookOpen, ChevronRight, EyeOff, Link2, ListOrdered, PenLine, Plus, SquarePen, Trash2 } from '@lucide/vue'
import type { ManagedChapter, ManagedSeries } from '~/utils/notebook'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '专栏管理' })

const { send, session } = useStudio()
const { $notify } = useNuxtApp()
interface Counts { id: string, total: number, visible: number, drafts: number, privateCount: number }
const [catalog, counts] = await Promise.all([useManagedSeries(), useStudioList<Counts[]>('series/counts', [])])
if (catalog.error.value || counts.error.value) throw catalog.error.value || counts.error.value
const rows = computed(() => {
  const totals = new Map(counts.data.value.map(row => [row.id, row]))
  return catalog.data.value.map(item => ({ item, ...totals.get(item.id) }))
})

const { search, filter, tabs, filtered } = useDeskFilter(rows, ['已公开', '未公开'],
  row => row.visible ? '已公开' : '未公开',
  ({ item }, term) => [item.name, item.summary].some(text => text.toLowerCase().includes(term)))

const editing = ref<ManagedSeries | null>()
const arranging = ref<{ item: ManagedSeries, chapters: ManagedChapter[] }>()
const deleting = ref<{ item: ManagedSeries, visible?: number }>()
const saving = ref(false)
const message = ref('')
const failed = ref(false)

function done(text: string) {
  editing.value = undefined
  arranging.value = undefined
  failed.value = false
  message.value = text
}

async function arrange(item: ManagedSeries) {
  saving.value = true
  message.value = ''
  try {
    const chapters = await $fetch<ManagedChapter[]>('/api/admin/series/' + item.id + '/chapters')
    arranging.value = { item, chapters }
  } catch {
    failed.value = true
    message.value = '暂时无法加载专栏目录，请重试。'
  } finally {
    saving.value = false
  }
}

async function remove() {
  const { item } = deleting.value!
  saving.value = true
  try {
    await send('admin/series/' + item.id + '?revision=' + item.revision, undefined, 'DELETE')
    await Promise.all([catalog.refresh(), counts.refresh()])
    $notify('series')
    done('专栏已删除，文章和草稿均已保留。')
  } catch (e) {
    failed.value = true
    message.value = saveMessage(e)
  } finally {
    deleting.value = undefined
    saving.value = false
  }
}
</script>

<template>
  <div>
    <DeskCollection v-if="session?.authenticated" v-model="search" v-model:filter="filter" title="专栏管理" kind="专栏"
      placeholder="搜索专栏名称或简介" :counts="tabs">
      <template #actions>
        <button class="primary" :disabled="saving" @click="editing = null"><Plus :size="18" />新建专栏</button>
      </template>
      <template #tools><span class="hint">有公开文章的专栏才会对访客显示</span></template>
      <div v-if="rows.length" class="sheets collection-list series-list">
        <header aria-hidden="true">
          <span>专栏名称</span><span>目录状态</span><span>草稿</span><span>关联文章</span><span>操作</span>
        </header>
        <article v-for="{ item, total, visible, privateCount, drafts } in filtered" :key="item.id">
          <div class="identity">
            <h2 :id="'series-' + item.id">
              <NuxtLink v-if="visible" :to="'/series/' + item.id">{{ item.name }}<ArrowUpRight :size="14" /></NuxtLink>
              <template v-else>{{ item.name }}</template>
            </h2>
            <p v-if="item.summary" class="description">{{ item.summary }}</p>
          </div>
          <div class="publication">
            <span v-if="visible" class="visibility visible"><BookOpen :size="14" />公开 {{ visible }} 篇</span>
            <span v-else class="visibility"><EyeOff :size="14" />暂无公开文章</span>
            <small v-if="privateCount">仅自己可见 {{ privateCount }} 篇</small>
          </div>
          <span class="draft-count" :class="{ none: !drafts }"><span>草稿 </span>{{ drafts ? drafts + ' 篇' : '—' }}</span>
          <NuxtLink class="count-link" :to="{ path: '/admin', query: { series: item.id } }"
            :aria-describedby="'series-' + item.id" title="查看关联文章，同一篇的草稿和发布稿只计一次">
            {{ total ?? 0 }} 篇文章<ChevronRight :size="14" />
          </NuxtLink>
          <div class="row-actions">
            <button class="row-action emphasis" :disabled="saving" aria-label="编排目录" title="编排目录" @click="arrange(item)">
              <ListOrdered :size="16" /><span>编排目录</span>
            </button>
            <NuxtLink class="row-action write" aria-label="写文章" title="写文章" :to="{ path: '/admin/write/new', query: { series: item.id } }">
              <SquarePen :size="15" /><span>写文章</span>
            </NuxtLink>
            <button class="row-action" aria-label="编辑" title="编辑专栏" :disabled="saving" @click="editing = item"><PenLine :size="16" /></button>
            <NuxtLink class="row-action" aria-label="查看引用" title="查看引用" :to="'/admin/links?target=series/' + item.id">
              <Link2 :size="16" />
            </NuxtLink>
            <button class="row-action remove" :disabled="saving" aria-label="删除专栏" title="删除专栏" @click="deleting = { item, visible }"><Trash2 :size="16" /></button>
          </div>
        </article>
      </div>
      <div v-else class="empty">
        <h2>还没有专栏</h2>
        <p>新建一个专栏，加入已有文章或开始写第一篇。</p>
      </div>
      <template #dialogs>
        <DeskNotice v-model="message" :error="failed" />
        <ConfirmAction v-if="deleting" action="删除专栏" :name="deleting.item.name" :busy="saving" danger
          :impact="deleting.visible ? { path: '/series/' + deleting.item.id } : undefined"
          @confirm="remove" @cancel="deleting = undefined">
          删除后，目录和专栏链接将失效。文章、草稿和项目关联会保留。当前发布稿不变，专栏内草稿的定时发布将取消。
        </ConfirmAction>
      </template>
    </DeskCollection>
    <LazySeriesDialog v-if="editing !== undefined" :item="editing ?? undefined" @close="editing = undefined"
      @saved="done(editing ? '专栏已更新。' : '专栏已创建，可以编排目录或写文章了。')" />
    <LazySeriesContents v-if="arranging" :item="arranging.item" :source="arranging.chapters"
      @close="arranging = undefined" @saved="done('专栏目录已更新。')" />
  </div>
</template>

<style scoped>
.series-list { --tracks: minmax(0, 1fr) 146px 80px 110px 300px; }
.hint { font-size: 12px; }
.publication { display: grid; gap: 3px; }
.publication small { font-size: 12px; color: var(--muted); }
.draft-count { font-size: 13px; color: var(--secondary); }
.draft-count > span { display: none; }
.series-list .row-action:is(.write, .emphasis) { width: auto; }
.series-list .row-action.remove:hover { background: #fff3f1; color: #b42f29; }
@container collection (max-width: 1050px) {
  .series-list { --tracks: minmax(0, 1fr) 120px 55px 85px 243px; }
  .write span { display: none; }
  .series-list .row-action.write { width: 36px; }
}
@container collection (max-width: 760px) {
  .series-list article {
    grid-template-columns: minmax(76px, auto) 1fr;
    grid-template-areas: 'identity identity' 'info info' 'count actions';
  }
  .publication { grid-area: info; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
  article:has(.draft-count:not(.none)) .publication { padding-right: 75px; }
  .publication .visibility, .draft-count { font-size: 12px; }
  .draft-count { grid-area: info; justify-self: end; color: var(--muted); }
  .draft-count > span { display: inline; }
  .none { display: none; }
}
@container collection (max-width: 380px) {
  .series-list .row-action.emphasis { width: 36px; }
  .emphasis span { display: none; }
}
</style>
