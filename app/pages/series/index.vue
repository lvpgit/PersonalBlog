<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'

const { series } = usePortfolio()
const description = '按主题整理的技术文章，可沿目录依次阅读。'
usePublicHead(() => ({ path: '/series', title: '技术专栏', description, noindex: !series.value.length }))
</script>

<template>
  <div class="inner">
    <PageHeading title="技术专栏" :description="series.length ? description : ''" />
    <NuxtLink v-for="(item, index) in series" :key="item.id" class="entry" :to="'/series/' + item.id">
      <span class="number numerals" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
      <div class="copy">
        <h2>{{ item.name }}</h2>
        <p v-if="item.summary">{{ item.summary }}</p>
        <div class="meta">{{ item.total }} 篇 <span>最近发布于 <time class="numerals" :datetime="item.latest">{{ item.latest.replaceAll('-', '.') }}</time></span></div>
      </div>
      <ArrowRight :size="21" :stroke-width="1.5" />
    </NuxtLink>
    <EmptyCollection v-if="!series.length">暂时没有公开的专栏。</EmptyCollection>
  </div>
</template>

<style scoped>
.entry {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center;
  gap: 4.6%; padding: 32px 4px; border-top: 1px solid var(--line);
}
.entry:last-child { border-bottom: 1px solid var(--line); }
.number { font-size: 27px; color: var(--folio); align-self: start; line-height: 1.25; }
.entry > svg { transition: transform .25s var(--ease); }
.entry:hover > svg { transform: translateX(4px); }
h2 { font-size: clamp(21px, 2vw, 26px); }
p { margin-top: 9px; color: var(--secondary); font-size: 15px; line-height: 1.85; }
.meta { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 16px; margin-top: 12px; color: var(--muted); font-size: 13px; }
.meta span { display: inline-flex; align-items: center; gap: 5px; }
.meta span::before { content: ''; width: 18px; height: 1px; margin-right: 11px; background: var(--rule); }
time { font-size: 15px; }
@media (min-width: 1001px) {
  .copy { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; column-gap: 6%; }
  .meta { grid-column: 2; grid-row: 1; margin: 0; }
}
@media (max-width: 650px) {
  .entry { grid-template-columns: auto minmax(0, 1fr); align-items: start; padding: 24px 0; gap: 15px; }
  .number { font-size: 21px; }
  .entry > svg { display: none; }
  .meta { gap: 2px 9px; font-size: 12px; }
  .meta span::before { width: 10px; margin-right: 4px; }
  time, p { font-size: 14px; }
}
</style>
