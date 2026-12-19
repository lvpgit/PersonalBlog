<script setup lang="ts">
import { ArrowRight, Star } from '@lucide/vue'
import landscape from '~/assets/landscape.webp'
import smallLandscape from '~/assets/landscape-small.webp'

const { site, selected } = usePortfolio()
usePublicHead(() => ({ path: '/' }))
const { data: highlights, error } = await useRecentArticles(true)
if (error.value) throw error.value
const lead = computed(() => highlights.value[0])
const recent = computed(() => highlights.value.slice(1))
const heading = computed(() => {
  if (highlights.value.every(post => post.featured)) return '精选文章'
  return lead.value?.featured ? '精选与近作' : '近期文章'
})

const illustration = {
  src: landscape,
  srcset: `${smallLandscape} 1180w, ${landscape} 1983w`,
  sizes: '(max-width: 760px) min(100vw, 500px), min(60vw, 748px)',
  width: 1983, height: 793, alt: '', fetchpriority: 'high',
} as const

if (lead.value || !selected.value.length) {
  useServerHead({
    link: [{
      rel: 'preload', as: 'image', imagesrcset: illustration.srcset, imagesizes: illustration.sizes,
      fetchpriority: 'high', tagPriority: 'high',
    }],
  })
}
</script>

<template>
  <div v-if="lead || selected.length" class="home shell">
    <h1 class="sr-only">{{ site.name }} · {{ site.headline }}</h1>
    <div class="panels" :class="{ paired: recent.length && selected.length }">
      <section v-if="lead" class="opening" aria-labelledby="lead-title">
        <NuxtLink class="entry headline" :to="'/articles/' + lead.id">
          <span class="eyebrow"><Star v-if="lead.featured" aria-label="精选" :size="14" fill="currentColor" />{{ lead.featured ? '精选文章' : '最新文章' }}</span>
          <h2 id="lead-title">{{ lead.title }}</h2>
          <p v-if="lead.summary">{{ lead.summary }}</p>
          <div class="meta">
            <time class="numerals" :datetime="lead.date">{{ lead.date.replaceAll('-', '.') }}</time>
            <span v-if="lead.tags.length">{{ lead.tags.join(' · ') }}</span>
          </div>
          <span class="read">阅读全文 <ArrowRight :size="20" /></span>
        </NuxtLink>
        <img class="illustration" v-bind="illustration">
      </section>

      <section v-if="recent.length" class="recent" aria-labelledby="recent-title">
        <header class="section-title">
          <h2 id="recent-title">{{ heading }}</h2>
          <NuxtLink to="/articles">全部文章 <ArrowRight :size="16" /></NuxtLink>
        </header>
        <NuxtLink v-for="post in recent" :key="post.id" class="entry row" :to="'/articles/' + post.id">
          <time class="numerals" :datetime="post.date">{{ compactDate(post.date) }}</time>
          <h3><Star v-if="post.featured" aria-label="精选" :size="13" fill="currentColor" />{{ post.title }}</h3>
          <span v-if="post.tags.length">{{ post.tags.at(-1) }}</span>
        </NuxtLink>
      </section>

      <section v-if="selected.length" class="projects" aria-labelledby="project-title">
        <header class="section-title">
          <h2 id="project-title">代表项目</h2>
          <NuxtLink to="/projects">全部项目 <ArrowRight :size="16" /></NuxtLink>
        </header>
        <ProjectSummary v-for="(project, index) in selected" :key="project.id" :project="project"
          :class="index ? 'other' : 'spotlight'" compact />
      </section>
    </div>
  </div>

  <header v-else class="opening shell">
    <div class="headline">
      <h1>{{ site.name }}</h1>
      <p>{{ site.headline }}</p>
      <p v-if="site.description" class="summary">{{ site.description }}</p>
    </div>
    <img class="illustration" v-bind="illustration">
  </header>
</template>

<style scoped>
.panels { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px 8%; padding-bottom: 32px; }
.paired { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); }
.opening { grid-column: 1 / -1; display: flex; align-items: center; min-height: 340px; padding: 35px 0 45px; position: relative; }
.illustration { position: absolute; width: 68%; height: auto; right: -3%; pointer-events: none; }
.headline { position: relative; z-index: 1; width: 50%; overflow-wrap: anywhere; display: flex; flex-direction: column; align-items: flex-start; }
.headline h1, .headline h2 { font: 650 clamp(31px, 2.84vw, 41px)/1.45 var(--serif); letter-spacing: .01em; margin-top: 18px; }
.headline p { font: 500 17px/1.95 var(--serif); color: var(--secondary); max-width: min(23em, 90%); text-wrap: pretty; margin-top: 13px; }
.meta { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 15px; margin-top: 17px; font-size: 13px; color: var(--muted); }
.meta time, .row time { font-size: 15px; white-space: nowrap; color: var(--muted); }
.meta span::before { content: ''; display: inline-block; width: 19px; height: 1px; background: var(--rule); vertical-align: middle; margin-right: 15px; }
.read { display: inline-flex; align-items: center; gap: 11px; margin-top: 26px; font: 600 15px/1.4 var(--serif); letter-spacing: .06em; color: var(--accent); }
.read svg, .row h3 { transition: transform .25s var(--ease); }
.headline:hover .read svg, .row:hover h3 { transform: translateX(4px); }
.opening:has(~ section) { border-bottom: 1px solid var(--rule); padding-bottom: 57px; }
.recent, .projects { padding-top: 16px; }
.row { display: flex; align-items: center; gap: 28px; min-height: 80px; padding-block: 18px; }
.row:not(:last-child) { border-bottom: 1px solid var(--line); }
.row h3 { min-width: 0; font-size: 18px; }
.row svg { display: inline; margin-right: 8px; color: var(--accent); }
.row span { font-size: 12.5px; margin-left: auto; max-width: 24%; color: var(--muted); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
@media (max-width: 1150px) {
  .panels { column-gap: 6%; }
  .headline h2 { font-size: 3.42vw; }
  .row { gap: 18px; }
  .row span { display: none; }
  .illustration { width: 62%; }
}
@media (max-width: 990px) {
  .opening { min-height: 305px; padding-top: 30px; }
  .headline p { font-size: 16px; }
  .row h3 { font-size: 17px; }
}
@media (max-width: 760px) {
  .panels { display: block; }
  .opening, .opening:has(~ section) { flex-direction: column; min-height: 0; padding: 14px 0 20px; }
  .headline { width: 100%; }
  .headline h1, .headline h2 { font-size: clamp(24px, 7.4vw, 34px); margin-top: 13px; }
  .headline p { max-width: 100%; font-size: 15px; margin-top: 9px; line-height: 1.86; }
  .meta { gap: 5px 10px; margin-top: 13px; font-size: 12px; }
  .meta time, .row time { font-size: 13px; }
  .read { margin-top: 16px; font-size: 13px; }
  .illustration { position: static; width: 108%; max-width: 500px; margin: 2px -4% 0; }
  .recent, .projects { padding-top: 22px; }
  .row { gap: 14px; padding-block: 17px; min-height: 0; }
  .row h3 { font-size: 16px; line-height: 1.6; }
}
</style>
