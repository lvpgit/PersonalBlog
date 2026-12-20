<script setup lang="ts">
import { ArrowLeft, ArrowRight, Bookmark } from '@lucide/vue'
import type { SeriesDetail } from '~/utils/notebook'

const id = String(useRoute().params.id)
const { data: item, error } = await useFetch<SeriesDetail>(usePublicApi('series/' + encodeURIComponent(id)), {
  key: 'public:series:' + id,
})
if (error.value && error.value.statusCode !== 404) throw error.value
if (!item.value && import.meta.server) setResponseStatus(404)
const shareUrl = usePublicHead(() => item.value && {
  path: '/series/' + item.value.id,
  title: item.value.name,
  description: item.value.summary || item.value.name + ' · 共 ' + item.value.chapters.length + ' 篇',
})
</script>

<template>
  <div v-if="item" class="inner series-page">
    <div class="actions">
      <NuxtLink to="/series" class="back"><ArrowLeft :size="17" />全部专栏</NuxtLink>
      <ShareActions :url="shareUrl" :title="item.name" />
    </div>
    <div class="book">
      <header>
        <span class="eyebrow">技术专栏</span>
        <h1 class="heading">{{ item.name }}</h1>
        <p v-if="item.summary">{{ item.summary }}</p>
        <NuxtLink v-if="item.chapters[0]" class="text-link" :to="'/articles/' + item.chapters[0].id">
          从第一篇读起 <ArrowRight :size="17" />
        </NuxtLink>
      </header>
      <nav aria-label="专栏目录">
        <div class="section-title">
          <h2><Bookmark :size="19" :stroke-width="1.6" />目录</h2>
          <span>共 {{ item.chapters.length }} 篇</span>
        </div>
        <ol>
          <li v-for="(post, index) in item.chapters" :key="post.id">
            <NuxtLink :to="'/articles/' + post.id">
              <span class="number numerals">{{ String(index + 1).padStart(2, '0') }}</span>
              <div>
                <h3>{{ post.title }}</h3>
                <p v-if="post.summary">{{ post.summary }}</p>
                <time class="numerals" :datetime="post.date">{{ post.date.replaceAll('-', '.') }}</time>
              </div>
              <ArrowRight :size="17" />
            </NuxtLink>
          </li>
        </ol>
      </nav>
    </div>
  </div>
  <MissingItem v-else />
</template>

<style scoped>
.series-page { --inner-width: 1060px; padding-top: 14px; }
.actions, h2 { display: flex; align-items: center; }
.actions { justify-content: space-between; margin-bottom: clamp(28px, 4.5vw, 66px); }
.back { margin: 0; min-height: 44px; }
.book { display: grid; grid-template-columns: 34% minmax(0, 1fr); gap: 9%; align-items: start; }
h1 { margin: 16px 0; }
p { color: var(--secondary); text-wrap: pretty; }
header p { font: 500 16px/1.95 var(--serif); white-space: pre-line; }
.text-link { min-height: 44px; margin-top: 18px; }
h2 { gap: 9px; }
h2 svg { color: var(--accent); }
.section-title span { color: var(--muted); font-size: 13px; }
ol { list-style: none; padding: 0; }
li a { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 14px; padding: 23px 0; border-bottom: 1px solid var(--line); }
.number { font-size: 23px; line-height: 1.4; color: var(--folio); }
h3 { font-size: 19px; line-height: 1.7; }
li p { margin-top: 5px; font-size: 14px; line-height: 1.85; }
time { display: block; margin-top: 8px; font-size: 14px; color: var(--muted); }
li svg { margin-top: 8px; transition: transform .25s var(--ease); }
li a:hover svg, .text-link:hover svg { transform: translateX(4px); }
@media (max-width: 800px) {
  .book { display: block; }
  .actions { margin-bottom: 16px; }
  header { margin-bottom: 30px; }
  h1 { margin: 10px 0; }
  header p { font-size: 15px; }
  .text-link { margin-top: 8px; }
  li a { grid-template-columns: 28px minmax(0, 1fr) auto; gap: 9px; padding-block: 18px; }
  .number { font-size: 20px; }
  h3 { font-size: 17px; }
}
</style>
