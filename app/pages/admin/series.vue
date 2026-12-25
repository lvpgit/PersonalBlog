<script setup lang="ts">
import { ArrowUpRight, ListOrdered, PenLine, Plus, SquarePen, Trash2 } from '@lucide/vue'
import type { ManagedChapter, ManagedSeries } from '~/utils/notebook'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '专栏管理' })

const { send, session } = useStudio()
const { $notify } = useNuxtApp()
interface Counts { id: string, visible: number, drafts: number, privateCount: number }
const [catalog, counts] = await Promise.all([useManagedSeries(), useStudioList<Counts[]>('series/counts', [])])
if (catalog.error.value || counts.error.value) throw catalog.error.value || counts.error.value
const rows = computed(() => {
  const totals = new Map(counts.data.value.map(row => [row.id, row]))
  return catalog.data.value.map(item => ({ item, ...totals.get(item.id) }))
})

const editing = ref<ManagedSeries | null>()
const arranging = ref<{ item: ManagedSeries, chapters: ManagedChapter[] }>()
const deleting = ref<ManagedSeries>()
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
  const item = deleting.value!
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
  <div class="desk">
    <template v-if="session?.authenticated">
      <DeskHeading title="专栏管理">
        <template #caption>收录已发布的文章，按阅读顺序编排目录。</template>
        <button class="primary" :disabled="saving" @click="editing = null"><Plus :size="18" />新建专栏</button>
      </DeskHeading>
      <div class="sheets">
        <article v-for="{ item, visible, privateCount, drafts } in rows" :key="item.id">
          <div>
            <h2>
              <NuxtLink v-if="visible" :to="'/series/' + item.id">{{ item.name }} <ArrowUpRight :size="15" /></NuxtLink>
              <template v-else>{{ item.name }}</template>
            </h2>
            <p v-if="item.summary">{{ item.summary }}</p>
            <div class="meta">
              <span v-if="visible" class="visible">公开 {{ visible }} 篇</span>
              <span v-else>暂无公开文章</span>
              <span v-if="privateCount">仅自己可见 {{ privateCount }} 篇</span>
              <span v-if="drafts">草稿 {{ drafts }} 篇</span>
            </div>
          </div>
          <div class="row-actions">
            <button class="row-action emphasis" :disabled="saving" @click="arrange(item)"><ListOrdered :size="16" />编排目录</button>
            <NuxtLink class="row-action" :to="{ path: '/admin/write/new', query: { series: item.id } }"><SquarePen :size="15" />写文章</NuxtLink>
            <button class="row-action" :disabled="saving" @click="editing = item"><PenLine :size="15" />编辑</button>
            <button class="row-action" :disabled="saving" aria-label="删除专栏" title="删除专栏" @click="deleting = item"><Trash2 :size="16" /></button>
          </div>
        </article>
        <div v-if="!rows.length" class="empty">
          <h2>还没有专栏</h2>
          <p>先创建一个专栏，再加入已有文章，或从第一篇开始写。</p>
          <p>只有你能看到空专栏。</p>
        </div>
      </div>
      <DeskNotice v-model="message" :error="failed" />
      <ConfirmAction v-if="deleting" action="删除专栏" :name="deleting.name" :busy="saving" danger
        @confirm="remove" @cancel="deleting = undefined">
        删除后，目录和专栏链接将失效。文章、草稿和项目关联会保留。当前发布稿不变，专栏内草稿的定时发布将取消。
      </ConfirmAction>
    </template>
    <LazySeriesDialog v-if="editing !== undefined" :item="editing ?? undefined" @close="editing = undefined"
      @saved="done(editing ? '专栏已更新。' : '专栏已创建，可以编排目录或写文章了。')" />
    <LazySeriesContents v-if="arranging" :item="arranging.item" :source="arranging.chapters"
      @close="arranging = undefined" @saved="done('专栏目录已更新。')" />
  </div>
</template>

<style scoped>
article { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 24px; padding: 25px 28px; }
article + article { border-top: 1px solid var(--hairline); }
h2 { font-size: 19px; font-weight: 550; }
h2 svg { display: inline; vertical-align: middle; color: var(--muted); }
p { font-size: 14px; color: var(--secondary); margin-top: 7px; }
article p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.meta { display: flex; flex-wrap: wrap; gap: 2px 15px; margin-top: 9px; font-size: 13px; color: var(--muted); }
.visible { color: #127261; }
.empty { padding-inline: 22px; }
.row-action:last-child:hover { color: #b73026; background: #fff2f2; }
@media (max-width: 820px) {
  article { grid-template-columns: minmax(0, 1fr); padding: 20px 15px 12px; gap: 9px; }
  .studio .row-actions { justify-content: flex-start; flex-wrap: wrap; margin-inline: -5px; }
  .row-action:last-child { margin-left: auto; min-width: 36px; }
}
@media (max-width: 360px) {
  .row-action:not(:first-child, :last-child) svg { display: none; }
}
</style>
