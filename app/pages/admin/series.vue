<script setup lang="ts">
import { ArrowUpRight, ListOrdered, PenLine, Plus, SquarePen, Trash2 } from '@lucide/vue'
import type { ArticleSummary, ManagedSeries } from '~/utils/notebook'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '专栏管理' })

const { send, session } = useStudio()
const { managedById } = usePortfolio()
const { $notify } = useNuxtApp()
const [catalog, articles] = await Promise.all([useManagedSeries(), useManagedArticles()])
if (catalog.error.value || articles.error.value) throw catalog.error.value || articles.error.value
const entries = computed(() => Object.values(articles.data.value ?? {}))
const published = computed(() => entries.value
  .filter(entry => entry.published)
  .sort((a, b) => (a.seriesPosition ?? 0) - (b.seriesPosition ?? 0) || b.changedAt - a.changedAt)
  .map(entry => entry.published!))
function privateReason(post: ArticleSummary) {
  return post.withdrawn ? '已撤回' : managedById(post.project)?.hidden ? '项目隐藏' : ''
}
const rows = computed(() => catalog.data.value.map(item => {
  const posts = published.value.filter(post => post.seriesId === item.id)
  const visible = posts.filter(post => !privateReason(post)).length
  const drafts = entries.value.filter(entry => entry.draft?.seriesId === item.id).length
  return { item, visible, drafts, privateCount: posts.length - visible }
}))

const editing = ref<ManagedSeries | null>()
const arranging = ref<ManagedSeries>()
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

async function remove() {
  const item = deleting.value!
  saving.value = true
  try {
    await send('admin/series/' + item.id + '?revision=' + item.revision, undefined, 'DELETE')
    await Promise.all([catalog.refresh(), articles.refresh()])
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
        <button class="primary" @click="editing = null"><Plus :size="18" />新建专栏</button>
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
            <button class="row-action emphasis" @click="arranging = item"><ListOrdered :size="16" />编排目录</button>
            <NuxtLink class="row-action" :to="{ path: '/admin/write/new', query: { series: item.id } }"><SquarePen :size="15" />写文章</NuxtLink>
            <button class="row-action" @click="editing = item"><PenLine :size="15" />编辑</button>
            <button class="row-action" aria-label="删除专栏" title="删除专栏" @click="deleting = item"><Trash2 :size="16" /></button>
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
        删除后，目录和专栏链接将失效。文章、草稿、项目关联和发布状态均会保留。
      </ConfirmAction>
    </template>
    <LazySeriesDialog v-if="editing !== undefined" :item="editing ?? undefined" @close="editing = undefined"
      @saved="done(editing ? '专栏已更新。' : '专栏已创建，可以编排目录或写文章了。')" />
    <LazySeriesContents v-if="arranging" :item="arranging" :articles="published" :private-reason="privateReason"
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
