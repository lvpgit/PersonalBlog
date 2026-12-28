<script setup lang="ts">
import { ArrowLeft, ArrowRight, BookOpenText } from '@lucide/vue'
import type { RouteLocationRaw } from 'vue-router'
import { renderMarkdown } from '~/utils/markdown'
import { rememberReading } from '~/utils/reading'
import type { ArticleDetail } from '~/utils/notebook'

const props = defineProps<{ post: ArticleDetail | null | undefined, preview?: boolean }>()
const post = toRef(props, 'post')
const { projectById, managedById } = usePortfolio()
const focused = ref(false)
const size = ref(0)
const share = useTemplateRef('share')
const content = computed(() => renderMarkdown(post.value?.body ?? '', {
  sectionLinks: !props.preview, imageSizes: post.value?.imageSizes,
}))
const project = computed(() => (props.preview ? managedById : projectById)(post.value?.project))
const lead = computed(() => {
  const current = post.value
  if (!current?.projectLead || current.projectLead.id === current.id) return
  return current.projectLead
})
const adjacent = computed(() => [
  { label: '上一篇', article: post.value?.previous },
  { label: '下一篇', article: post.value?.next },
].filter(link => link.article))
const direction = computed(() => adjacent.value.find(link => link.article?.id === lead.value?.id)?.label)
const links = computed(() => post.value?.series ? adjacent.value : adjacent.value.filter(link => link.article?.id !== lead.value?.id))
const shareUrl = usePublicHead(() => {
  const article = post.value
  if (!article) return
  const { cover, excerpt } = content.value
  return {
    path: '/articles/' + article.id,
    title: article.title,
    description: article.summary.trim() || excerpt || article.title,
    published: article.date,
    image: cover?.src || project.value?.cover,
    imageAlt: cover ? cover.alt : project.value && project.value.name + ' 项目封面',
  }
})

// 短文可能一屏就能看完。主动从页尾翻篇或回目录时才记为已读。
function finishShortChapter() {
  const current = post.value
  if (current?.seriesId && !props.preview && !scrollY) rememberReading(current.id, 100, current.seriesId)
}

const router = useRouter()
const place = useFeedPosition()
const back = ref<{ to: RouteLocationRaw, label: string }>({ to: '/articles', label: '全部文章' })
// 进入文章时记住列表来源，后续章节跳转不会覆盖它。
onMounted(() => {
  if (props.preview) return
  const previous = router.options.history.state.back || document.referrer
  if (!previous || typeof previous !== 'string') return
  const url = new URL(previous, location.origin)
  if (url.origin !== location.origin) return
  const to = url.pathname + url.search + url.hash
  if (url.pathname === '/articles') {
    // 正文刷新后也能恢复来源列表，仅将位置附在当前浏览记录上。
    if (history.state?.feedPosition) place.value = history.state.feedPosition
    else if (place.value.path === to) history.replaceState({ ...history.state, feedPosition: { ...place.value } }, '')
    back.value = {
      to: { path: url.pathname, query: router.resolve(to).query, state: { restoreFeed: true } },
      label: '返回文章列表',
    }
  } else if (post.value?.seriesId && url.pathname === '/series/' + post.value.seriesId) back.value = { to, label: '返回专栏' }
  else if (url.pathname === '/archive') back.value = { to, label: '返回归档' }
  else if (project.value && url.pathname === '/projects/' + project.value.id) back.value = { to, label: '返回项目' }
})
</script>

<template>
  <div v-if="post" class="inner reading" :class="{ focused }" :style="{ '--text-offset': size + 'px' }">
    <div id="reading-actions">
      <NuxtLink class="back" :to="back.to" :title="back.label"><ArrowLeft :size="17" /><span>{{ back.label }}</span></NuxtLink>
      <ShareActions v-if="!preview" ref="share" :url="shareUrl" :title="post.title" />
    </div>
    <ArticleBody :post="post" :project="project" :html="content.html" :representative="post.projectLead?.id === post.id"
      @copy-section="share?.copy($event)">
      <template #meta>
        <NuxtLink v-if="post.series" class="series-link" :to="'/series/' + post.seriesId">
          <BookOpenText :size="15" /><span>{{ post.series.name }} · 第 {{ post.series.number }} / {{ post.series.total }} 篇</span>
        </NuxtLink>
      </template>
      <div class="guide-column" :class="{ 'with-series': post.series && !preview }">
        <ReadingGuide v-model:focus="focused" v-model:size="size" :chapters="content.headings"
          :post-id="post.id" :series-id="post.seriesId" :series="post.series" :preview="preview" />
      </div>
    </ArticleBody>
    <footer v-if="post.series || project || links.length">
      <div v-if="post.series" class="related">
        <h2>{{ post.series.name }}</h2>
        <NuxtLink class="text-link" :to="'/series/' + post.seriesId" @click="finishShortChapter">
          专栏目录 <ArrowRight :size="16" />
        </NuxtLink>
      </div>
      <div v-else-if="project" class="related">
        <h2 v-if="lead || links.length">同项目阅读</h2>
        <NuxtLink class="text-link" :to="'/projects/' + project.id + '#log'">
          {{ project.name }} · 全部开发记录 <ArrowRight :size="16" />
        </NuxtLink>
      </div>
      <ProjectLead v-if="lead && !post.series" :article="lead" :direction="direction" />
      <nav v-if="links.length" :aria-label="post.series ? '专栏阅读' : '继续阅读'">
        <NuxtLink v-for="{ article, label } in links" :key="label" :to="'/articles/' + article?.id" @click="finishShortChapter">
          <span>{{ label }}</span>{{ article?.title }}
        </NuxtLink>
      </nav>
      <div v-if="post.series && project" class="project-links">
        <NuxtLink :to="'/projects/' + project.id + '#log'">{{ project.name }} · 全部开发记录</NuxtLink>
        <NuxtLink v-if="lead && !direction" :to="'/articles/' + lead.id">代表文章 · {{ lead.title }}</NuxtLink>
      </div>
    </footer>
  </div>
  <MissingItem v-else />
</template>

<style scoped>
.reading { padding-top: 14px; }
.guide-column { display: contents; }
@media (min-width: 1001px) {
  /* 给两侧栏留出额外宽度，保持标题、正文和文末导航同列。 */
  .reading:not(.focused) {
    --inner-width: calc(var(--site-width) + 80px);
    --gutter: 3.5vw;
    --guide-gap: min(5vw, 76px);
  }
  .reading:not(.focused) article {
    display: grid; grid-template-columns: minmax(0, 1fr) var(--guide-width); grid-template-rows: auto 1fr auto;
    column-gap: var(--guide-gap); align-items: start;
  }
  .reader-guide, .reading:not(.focused) .with-series { grid-column: 2; grid-row: 1 / 4; }
  /* 长专栏只在侧栏内滚动，切换目录时正文高度和阅读进度不变。 */
  .reading:not(.focused) .with-series { display: block; align-self: stretch; container-type: size; min-height: 292px; }
  .with-series .reader-guide { --list-limit: calc(100cqh - 152px); }
  .reading:not(.focused) footer, .reading:not(.focused) #reading-actions { margin-right: calc(var(--guide-width) + var(--guide-gap)); }
  .reading.focused { max-width: min(820px, 100vw - 320px); padding-top: 36px; }
}
#reading-actions { display: flex; align-items: center; gap: 16px; margin-bottom: 14px; }
.back { min-height: 44px; margin: 0 auto 0 0; }
footer { margin-top: 28px; border-top: 1px solid var(--line); padding-top: 24px; }
.focused #reading-actions { display: none; }
@media (min-width: 1160px) {
  .reading:not(.focused) {
    display: grid; grid-template-columns: clamp(128px, 9vw, 144px) minmax(0, 1fr);
    column-gap: var(--guide-gap); padding-top: 36px;
  }
  .reading:not(.focused) footer { grid-column: 2; }
  .reading:not(.focused) #reading-actions {
    position: sticky; top: calc(var(--nav-height) + 24px); margin: 0; align-self: start;
    flex-direction: column; align-items: flex-start; gap: 6px;
  }
  .reading :deep(.share-actions) {
    flex-direction: column; align-items: flex-start; width: 100%; gap: 0;
    border-top: 1px solid var(--line); padding-top: 8px;
  }
}
:global(.public-site:has(.reading.focused) > :is(.topbar, .bottom)) { display: none; }
:global(.public-site:has(.reading.focused)) { background: var(--paper); }
@media (max-width: 1000px) {
  .reading { padding-top: 12px; max-width: 810px; }
  .reading :deep(.article-heading) { border: 0; padding-bottom: 0; margin-bottom: 18px; }
  #reading-actions { margin-bottom: 8px; }
  .reading.focused { padding-top: 0; }
}
/* 续读按钮在滚动后消失，工具栏换行会改变文章高度和已保存的阅读位置。 */
@media (max-width: 540px) {
  #reading-actions { gap: 4px; }
  #reading-actions:has(.resume) .back { min-width: 38px; justify-content: flex-start; }
  #reading-actions:has(.resume) .back span, #reading-actions:has(.resume) :deep(.share-actions span) {
    position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden;
  }
  #reading-actions:has(.resume) :deep(.share-actions) { gap: 0; }
  #reading-actions:has(.resume) :deep(.share-actions button) { width: 40px; justify-content: center; }
}
@media (max-width: 340px) {
  #reading-actions :deep(.resume svg) { display: none; }
}
.series-link { display: inline-flex; align-items: center; gap: 6px; color: var(--accent); min-width: 0; }
.series-link svg { flex: none; }
.project-links { display: flex; flex-wrap: wrap; gap: 10px 20px; border-top: 1px solid var(--hairline); padding-top: 16px; color: var(--muted); font-size: 14px; overflow-wrap: anywhere; }
nav { display: flex; gap: 28px; justify-content: space-between; }
.related { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
.related h2 { font: 550 19px/1.6 var(--serif); }
footer > * + * { margin-top: 18px; }
.text-link { overflow-wrap: anywhere; }
nav a { overflow-wrap: anywhere; font-size: 16px; font-weight: 500; }
nav span { display: block; color: var(--muted); font-size: 13px; margin-bottom: 4px; }
@media (max-width: 600px) { nav { flex-direction: column; gap: 18px; } }
</style>
