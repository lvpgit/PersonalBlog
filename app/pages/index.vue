<script setup lang="ts">
import { ArrowRight, ArrowUpRight, Star } from '@lucide/vue'

const { site, selected } = usePortfolio()
usePublicHead(() => ({ path: '/' }))
const { data: highlights, error } = await useRecentArticles(true)
if (error.value) throw error.value
const heading = computed(() => {
  if (!highlights.value.some(p => p.featured)) return '最近文章'
  return highlights.value.every(p => p.featured) ? '精选文章' : '精选与近作'
})
</script>

<template>
  <div v-if="highlights.length || selected.length" class="home shell">
    <h1 class="sr-only">{{ site.name }} · {{ site.headline }}</h1>
    <div class="panels">
      <section v-if="highlights.length" class="recent" aria-labelledby="recent-title">
        <header>
          <h2 id="recent-title">{{ heading }}</h2>
          <NuxtLink to="/articles">全部文章 <ArrowRight :size="16" /></NuxtLink>
        </header>
        <NuxtLink v-for="post in highlights" :key="post.id" class="entry" :to="'/articles/' + post.id">
          <div class="meta">
            <time class="numerals" :datetime="post.date">{{ post.date.replaceAll('-', '.') }}</time>
            <Star v-if="post.featured" aria-label="精选" :size="13" fill="currentColor" />
            <span v-if="post.tags.length">{{ post.tags.join(' · ') }}</span>
          </div>
          <h3>{{ post.title }}</h3>
          <p v-if="post.summary">{{ post.summary }}</p>
        </NuxtLink>
      </section>
      <section v-if="selected[0]" class="projects" aria-labelledby="project-title">
        <header>
          <h2 id="project-title">代表项目</h2>
          <NuxtLink to="/projects">全部项目 <ArrowRight :size="16" /></NuxtLink>
        </header>
        <ProjectSummary :project="selected[0]" spotlight />
        <NuxtLink v-for="project in selected.slice(1)" :key="project.id" class="other" :to="'/projects/' + project.id">
          <h3>{{ project.name }}<small v-if="project.title">{{ project.title }}</small></h3>
          <ArrowUpRight :size="16" />
        </NuxtLink>
      </section>
    </div>
  </div>

  <header v-else class="empty-home shell">
    <div>
      <h1>{{ site.name }}</h1>
      <p class="subtitle">{{ site.headline }}</p>
      <p v-if="site.description" class="summary">{{ site.description }}</p>
    </div>
    <img src="~/assets/mist.svg" width="502" height="270" alt="">
  </header>
</template>

<style scoped>
.panels {
  display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); column-gap: 8%;
  padding-block: clamp(38px, 5vw, 54px) 40px;
}
section:only-child { grid-column: 1 / -1; width: min(100%, 760px); justify-self: center; }
.projects:only-child { max-width: 560px; }
section header, header a, .meta, .other { display: flex; align-items: center; }
section header { justify-content: space-between; gap: 10px; padding-bottom: 19px; border-bottom: 1px solid var(--line); }
h2 { font-size: 28px; font-weight: 600; letter-spacing: .035em; }
header a { font-size: 13px; color: var(--muted); gap: 7px; min-height: 42px; }
header a:hover, .other:hover svg { color: var(--accent); }
svg { transition: transform .24s var(--ease); }
header a:hover svg { transform: translateX(3px); }
.entry { display: block; padding-block: 23px 25px; }
.entry + .entry, .other { border-top: 1px solid var(--line); }
.meta { gap: 12px; color: var(--muted); font-size: 12px; line-height: 1.6; }
.meta time { flex: none; font-size: 12.5px; }
.meta svg { color: var(--accent); }
.meta span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta span::before { content: ''; display: inline-block; width: 15px; margin-right: 12px; vertical-align: middle; border-top: 1px solid #a5b6cf; }
h3 { font-size: 22px; font-weight: 600; line-height: 1.48; letter-spacing: .005em; }
.entry h3 { margin-top: 8px; }
.entry p { color: var(--muted); font-size: 14px; line-height: 1.85; margin-top: 7px; text-wrap: pretty; }
.entry h3, .entry p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.other { padding: 18px 0; gap: 15px; }
.other::before { content: ''; width: 16px; height: 18px; flex: none; border-radius: 3px;
  background: repeating-linear-gradient(#468a84 0 2px, transparent 2px 4px); transform: skewY(-14deg); }
.other + .other::before { background: repeating-linear-gradient(105deg, #d98442 0 2px, transparent 2px 5px); border-radius: 50%; transform: none; }
.other h3 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 15px; font: 500 21px/1.35 Georgia, var(--serif); }
.other small { font: 400 14px/1.6 var(--sans); color: var(--muted); }
.other svg { color: var(--muted); margin-left: auto; }
.other:hover svg { transform: translate(2px, -2px); }
.empty-home { display: grid; grid-template-columns: minmax(0, 1fr) 46%; align-items: center; gap: 6%; padding-block: 17svh; }
.empty-home img { height: auto; }
.empty-home h1 { font-size: clamp(35px, 4vw, 56px); }
.subtitle { margin-top: 9px; color: var(--muted); }
.summary { margin-top: 18px; font-size: 17px; line-height: 1.9; color: var(--secondary); }
@media (max-width: 1010px) {
  .panels { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); column-gap: 6%; }
  h3 { font-size: 20px; }
  .entry p { font-size: 13px; }
}
@media (max-width: 760px) {
  .panels { display: block; padding-block: 29px 36px; }
  section:only-child { margin-inline: auto; }
  section header { padding-bottom: 9px; }
  h2 { font-size: 23px; }
  h3 { font-size: 18px; }
  .entry { padding-block: 18px; }
  .entry h3 { text-wrap: balance; }
  .entry h3, .entry p { margin-top: 6px; }
  .recent:not(:only-child) .entry:nth-of-type(n+3) { display: none; }
  .recent + .projects { margin-top: 26px; }
  .other { padding-block: 16px; }
  .empty-home { display: block; padding-block: 11svh 44px; }
  .empty-home img { width: min(100%, 440px); margin: 5svh auto 0; }
  .summary { font-size: 15px; }
}
</style>
