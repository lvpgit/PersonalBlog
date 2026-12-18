<script setup lang="ts">
import { ArrowLeft, ArrowRight } from '@lucide/vue'
import { renderMarkdown } from '~/utils/markdown'
import type { ArticleDetail } from '~/utils/notebook'

const { projectById } = usePortfolio()
const id = String(useRoute().params.id)
const { data: post, error } = await useFetch<ArticleDetail>(usePublicApi('articles/' + encodeURIComponent(id)), {
  key: 'public:article:' + id,
})
if (error.value && error.value.statusCode !== 404) throw error.value
if (!post.value && import.meta.server) setResponseStatus(404)
const focused = ref(false)
const size = ref(0)
const content = computed(() => renderMarkdown(post.value?.body ?? ''))
const project = computed(() => projectById(post.value?.project))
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
const links = computed(() => adjacent.value.filter(link => link.article?.id !== lead.value?.id))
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

const router = useRouter()
const back = ref({ to: '/articles', label: '全部文章' })
// 进入文章时记住列表来源，后续章节跳转不会覆盖它。
onMounted(() => {
  const previous = router.options.history.state.back || document.referrer
  if (!previous || typeof previous !== 'string') return
  const url = new URL(previous, location.origin)
  if (url.origin !== location.origin) return
  const to = url.pathname + url.search + url.hash
  if (url.pathname === '/articles' && url.search) back.value = { to, label: '返回文章列表' }
  else if (url.pathname === '/archive') back.value = { to, label: '返回归档' }
  else if (project.value && url.pathname === '/projects/' + project.value.id) back.value = { to, label: '返回项目' }
})
</script>

<template>
  <div v-if="post" class="inner reading" :class="{ focused }" :style="{ '--text-offset': size + 'px' }">
    <div id="reading-actions">
      <NuxtLink class="back" :to="back.to" :title="back.label"><ArrowLeft :size="17" /><span>{{ back.label }}</span></NuxtLink>
      <ShareActions :url="shareUrl" :title="post.title" />
    </div>
    <ArticleBody :post="post" :html="content.html" :representative="post.projectLead?.id === post.id">
      <ReadingGuide v-model:focus="focused" v-model:size="size" :chapters="content.headings" :post-id="post.id" />
    </ArticleBody>
    <footer v-if="project || links.length">
      <div v-if="project" class="related">
        <h2 v-if="lead || links.length">同项目阅读</h2>
        <NuxtLink class="text-link" :to="'/projects/' + project.id + '#log'">
          {{ project.name }} · 全部开发记录 <ArrowRight :size="16" />
        </NuxtLink>
      </div>
      <ProjectLead v-if="lead" :article="lead" :direction="direction" />
      <nav v-if="links.length" aria-label="继续阅读">
        <NuxtLink v-for="{ article, label } in links" :key="label" :to="'/articles/' + article?.id">
          <span>{{ label }}</span>{{ article?.title }}
        </NuxtLink>
      </nav>
    </footer>
  </div>
  <MissingItem v-else />
</template>

<style scoped>
.reading {
  --reading-width: 684px;
  --inner-width: 978px;
  padding-top: 14px;
}
.reading:not(.focused) article {
  display: grid; grid-template-columns: 190px minmax(0, var(--reading-width)); grid-template-rows: auto 1fr auto;
  justify-content: space-between; column-gap: 7.5%; align-items: start;
}
.reading :deep(.article-heading) { grid-column: 1 / -1; }
.reader-guide { grid-column: 1; grid-row: 2 / 4; }
#reading-actions { display: flex; align-items: center; gap: 16px; margin-bottom: 23px; }
.back { min-height: 44px; margin: 0 auto 0 0; }
/* 仅为章节留出跳转间距，避免聚焦顶部悬停按钮时浏览器滚动整页。 */
:global(html:has(.reading)) { scroll-padding-top: 0; }
.reading :deep(.prose [id]) { scroll-margin-top: 32px; }
footer { max-width: var(--reading-width); margin: 28px 0 0 auto; border-top: 1px solid var(--line); padding-top: 24px; }
.reading.focused { max-width: var(--reading-width); }
.focused :deep(.article-heading .artwork) { display: none; }
.focused #reading-actions { display: none; }
:global(.public-site:has(.reading.focused) > :is(.topbar, .bottom)) { display: none; }
:global(.public-site:has(.reading.focused)) { background: var(--paper); }
@media (max-width: 1000px) {
  .reading { max-width: var(--reading-width); padding-top: 12px; }
  .reading:not(.focused) article { display: block; }
  .reading :deep(.article-heading) { border: 0; padding-bottom: 0; margin-bottom: 18px; }
  #reading-actions { margin-bottom: 8px; }
  .reading.focused { padding-top: 0; }
  .reading :deep(.prose [id]) { scroll-margin-top: 84px; }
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
nav { display: flex; gap: 28px; justify-content: space-between; }
.related { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
.related h2 { font: 550 19px/1.6 var(--serif); }
footer > * + * { margin-top: 18px; }
.text-link { overflow-wrap: anywhere; }
nav a { overflow-wrap: anywhere; font-size: 16px; font-weight: 500; }
nav span { display: block; color: var(--muted); font-size: 13px; margin-bottom: 4px; }
@media (max-width: 600px) { nav { flex-direction: column; gap: 18px; } }
</style>
