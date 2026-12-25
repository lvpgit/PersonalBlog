<script setup lang="ts">
import { ArrowRight, Star } from '@lucide/vue'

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
</script>

<template>
  <div v-if="lead || selected.length" class="home shell">
    <h1 class="sr-only">{{ site.name }} · {{ site.headline }}</h1>
    <div class="panels" :class="{ paired: recent.length && selected.length }">
      <section v-if="lead" class="opening" aria-labelledby="lead-title">
        <NuxtLink class="entry headline" :to="'/articles/' + lead.id">
          <div>
            <span class="eyebrow"><Star v-if="lead.featured" aria-label="精选" :size="14" fill="currentColor" />{{ lead.featured ? '精选文章' : '最新文章' }}</span>
            <h2 id="lead-title">{{ lead.title }}</h2>
            <div class="meta">
              <time class="numerals" :datetime="lead.date">{{ lead.date.replaceAll('-', '.') }}</time>
              <span v-if="lead.tags.length">{{ lead.tags.join(' · ') }}</span>
            </div>
          </div>
          <div class="synopsis">
            <p v-if="lead.summary">{{ lead.summary }}</p>
            <span class="read">阅读全文 <ArrowRight :size="20" /></span>
          </div>
        </NuxtLink>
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

  <header v-else class="intro shell">
    <h1>{{ site.name }}</h1>
    <p>{{ site.headline }}</p>
    <p v-if="site.description" class="summary">{{ site.description }}</p>
  </header>
</template>

<style scoped>
.home { --columns: minmax(0, 1.6fr) minmax(0, 1fr); --gap: 8%; }
.panels, .headline { display: grid; column-gap: var(--gap); }
.panels { grid-template-columns: minmax(0, 1fr); padding-bottom: 32px; }
.paired, .headline { grid-template-columns: var(--columns); }
.opening { grid-column: 1 / -1; border-top: 1px solid var(--line); }
.opening:has(~ section) { border-bottom: 1px solid var(--rule); }
.headline, .intro { padding-block: clamp(42px, 4.6vw, 70px); overflow-wrap: anywhere; }
.headline { align-items: center; }
.headline:not(:has(p)) { grid-template-columns: minmax(0, 1fr) auto; }
.headline h2, .intro h1 { font: 650 clamp(32px, 3.25vw, 48px)/1.42 var(--serif); letter-spacing: .01em; text-wrap: balance; }
.headline h2 { margin-top: 15px; }
.headline p, .intro p { font: 500 17px/1.95 var(--serif); color: var(--secondary); text-wrap: pretty; }
.intro p { margin-top: 12px; max-width: 38em; }
.meta { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 15px; margin-top: 20px; font-size: 13px; color: var(--muted); }
.meta time, .row time { font-size: 15px; white-space: nowrap; color: var(--muted); }
.meta span::before { content: ''; display: inline-block; width: 19px; height: 1px; background: var(--rule); vertical-align: middle; margin-right: 15px; }
.read { display: inline-flex; align-items: center; gap: 11px; font: 600 15px/1.4 var(--serif); letter-spacing: .06em; color: var(--accent); }
p + .read { margin-top: 20px; }
.read svg, .row h3 { transition: transform .25s var(--ease); }
.headline:hover .read svg, .row:hover h3 { transform: translateX(4px); }
.recent, .projects { padding-top: 36px; }
.row { display: flex; align-items: center; gap: 28px; min-height: 80px; padding-block: 18px; }
.row:not(:last-child) { border-bottom: 1px solid var(--line); }
.row h3 { min-width: 0; font-size: 18px; }
.row svg { display: inline; margin-right: 8px; color: var(--accent); }
.row span { font-size: 12.5px; margin-left: auto; max-width: 24%; color: var(--muted); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
@media (max-width: 1150px) {
  .home { --gap: 6%; }
  .row { gap: 18px; }
  .row span { display: none; }
}
@media (max-width: 990px) {
  .headline p { font-size: 16px; }
  .row h3 { font-size: 17px; }
}
@media (max-width: 760px) {
  .panels, .headline { display: block; }
  .headline, .intro { padding-block: 25px 28px; }
  .headline h2, .intro h1 { font-size: clamp(25px, 7.5vw, 35px); }
  .headline h2 { margin-top: 11px; }
  .headline p, .intro p { font-size: 15px; line-height: 1.86; }
  .meta { gap: 5px 10px; margin-top: 13px; font-size: 12px; }
  .meta time, .row time { font-size: 13px; }
  .meta span::before { margin-right: 10px; }
  .synopsis, p + .read { margin-top: 15px; }
  .read { font-size: 14px; }
  .recent, .projects { padding-top: 25px; }
  .row { gap: 14px; padding-block: 17px; min-height: 0; }
  .row h3 { font-size: 16px; line-height: 1.6; }
}
</style>
