<script setup lang="ts">
import { Bookmark, Pin, Star } from '@lucide/vue'
import type { ArticleLink, ArticleSummary } from '~/utils/notebook'

const { projectById } = usePortfolio()
type Post = ArticleLink & Partial<ArticleSummary>
const props = defineProps<{ articles: Post[], compact?: boolean, terse?: boolean, showPins?: boolean, leadId?: string, filters?: { type?: string, q?: string } }>()
const words = computed(() => searchWords(props.filters?.q || ''))
const rows = computed(() => props.articles.map(post => {
  const { to, snippet } = articleResult(post, words.value, 36)
  return { post, to, description: snippet || post.summary }
}))
</script>

<template>
  <div v-if="compact || terse" class="rows">
    <NuxtLink v-for="post in articles" :key="post.id" class="post-link entry" :to="'/articles/' + post.id">
      <span><Bookmark v-if="post.id === leadId" aria-label="代表文章" :size="14" fill="currentColor" /><Star v-if="post.featured" aria-label="精选" :size="13" fill="currentColor" />{{ post.title }}</span>
      <time class="numerals" :datetime="post.date">{{ compact ? compactDate(post.date) : post.date.replaceAll('-', '.') }}</time>
    </NuxtLink>
  </div>
  <div v-else class="post-list">
    <article v-for="{ post, to, description } in rows" :key="post.id" class="post-item">
      <NuxtLink class="post-link" :to="to">
        <h2><SearchText :text="post.title" :words="words" /></h2>
        <p v-if="description"><SearchText :text="description" :words="words" /></p>
      </NuxtLink>
      <div class="details">
        <time class="numerals" :datetime="post.date">{{ post.date.replaceAll('-', '.') }}</time>
        <div class="tags">
          <span v-if="showPins && post.pinned" class="mark"><Pin :size="13" />置顶</span>
          <span v-if="post.featured" class="mark"><Star :size="13" />精选</span>
          <NuxtLink v-if="post.project" class="mark" :to="'/projects/' + post.project">
            <SearchText :text="projectById(post.project)?.name || ''" :words="words" />
          </NuxtLink>
          <NuxtLink v-for="tag in post.tags" :key="tag" :to="{ path: '/articles', query: { ...filters, tag } }">#<SearchText :text="tag" :words="words" /></NuxtLink>
        </div>
      </div>
    </article>
  </div>
</template>

<style scoped>
.post-link { display: block; overflow-wrap: anywhere; }
.post-item { padding: 29px 0 23px; border-top: 1px solid var(--line); }
.post-item:last-child { border-bottom: 1px solid var(--line); }
.details { display: flex; align-items: center; flex-wrap: wrap; gap: 0 16px; margin-top: 9px; font-size: 14px; color: var(--muted); overflow-wrap: anywhere; }
.tags { display: contents; }
.tags a { display: inline-block; line-height: 36px; }
.tags a:hover { text-decoration: underline; text-underline-offset: 4px; }
.mark { display: inline-flex; align-items: center; gap: 4px; color: var(--accent); }
h2 { font-size: 24px; letter-spacing: 0; }
p { color: var(--secondary); margin-top: 8px; font-size: 16px; line-height: 1.92; text-wrap: pretty; }
.entry { display: flex; justify-content: space-between; align-items: center; gap: 16px; font-size: 17px; min-height: 62px; padding-block: 15px; }
.entry:not(:last-child) { border-bottom: 1px solid var(--hairline); }
.entry span { font: 525 1em/1.7 var(--serif); text-wrap: balance; transition: transform .22s var(--ease); }
.entry svg { display: inline; margin-right: 8px; color: var(--accent); }
.entry:hover span { transform: translateX(3px); }
time { font-size: 14px; white-space: nowrap; color: var(--muted); }
@media (min-width: 1001px) {
  .post-item { display: grid; grid-template-columns: 10% minmax(0, 1fr) 22%; gap: 4%; align-items: baseline; padding-block: 30px; }
  .post-item .post-link { grid-column: 2; grid-row: 1; }
  .details { display: contents; }
  .details time { grid-column: 1; grid-row: 1; font-size: 16px; }
  .tags { grid-column: 3; grid-row: 1; display: flex; flex-wrap: wrap; gap: 0 16px; align-items: center; justify-content: flex-end; }
}
@media (max-width: 960px) {
  .entry { font-size: 16px; }
  time { font-size: 13px; }
}
@media (max-width: 750px) {
  .entry { gap: 10px; padding: 13px 0; min-height: 54px; }
  .post-item { padding: 22px 0 15px; }
  .details { font-size: 13px; gap: 0 13px; margin-top: 5px; }
  .tags a { line-height: 40px; }
  h2 { font-size: 20px; }
  p { font-size: 15px; }
}
@media (max-width: 450px) {
  .entry { font-size: clamp(15px, 4vw, 16px); }
}
@media (max-width: 365px) {
  .entry { font-size: 14.5px; min-height: 46px; padding-block: 10px; }
  .entry span { letter-spacing: -.015em; }
  time { font-size: 12px; }
}
</style>
