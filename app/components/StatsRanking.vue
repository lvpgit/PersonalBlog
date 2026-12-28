<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import type { VisitRank } from '~/utils/stats'

defineProps<{
  label: string
  path: string
  items: VisitRank[]
  comparable: boolean
  days: number
}>()

function difference({ views, previousViews }: VisitRank) {
  const change = views - previousViews
  if (!change) return '持平'
  return (change > 0 ? '+' : '−') + visitCount(Math.abs(change))
}
</script>

<template>
  <section :class="{ comparable }">
    <div class="columns">
      <h2>{{ label }}排行 <small>近 {{ days }} 天</small></h2>
      <template v-if="items.length">
        <span>浏览量</span>
        <span v-if="comparable" title="较上期增加或减少的浏览次数">较上期</span>
      </template>
    </div>
    <ol v-if="items.length">
      <li v-for="(item, i) in items" :key="item.id">
        <NuxtLink :to="path + item.id" :title="item.title">
          <span class="order" aria-hidden="true">0{{ i + 1 }}</span>
          <div>
            <span class="name">{{ item.title }}</span>
            <div class="track"><div :style="{ width: item.views * 100 / items[0]!.views + '%' }" /></div>
          </div>
          <span class="count" :title="item.views.toLocaleString('zh-CN')">{{ visitCount(item.views) }}</span>
          <span v-if="comparable" :class="{ up: item.views > item.previousViews, down: item.views < item.previousViews }"
            :title="'上期 ' + item.previousViews.toLocaleString('zh-CN') + ' 次'">
            <span class="sr-only">较上期</span>{{ difference(item) }}
          </span>
          <ArrowUpRight :size="14" aria-hidden="true" />
        </NuxtLink>
      </li>
    </ol>
    <p v-else>暂无{{ label }}浏览记录</p>
  </section>
</template>

<style scoped>
section { container-type: inline-size; }
.columns, a {
  --tracks: 19px minmax(0, 1fr) 58px;
  display: grid; align-items: center; grid-template-columns: var(--tracks); column-gap: 12px;
}
.columns { padding-bottom: 12px; border-bottom: 1px solid var(--line); font-size: 12px; }
.comparable :is(.columns, a) { grid-template-columns: var(--tracks) 74px; }
h2 { grid-column: span 2; font-size: 17px; font-weight: 600; }
small { font-size: 12px; font-weight: 400; margin-left: 8px; }
small, .columns > span, .order, p { color: var(--muted); }
.columns > span, .count, .count + span { text-align: right; white-space: nowrap; }
ol { list-style: none; padding: 0; }
li + li { border-top: 1px solid var(--hairline); }
a { position: relative; min-height: 60px; padding: 12px 0; font-size: 14px; }
a:hover .name { color: var(--accent); }
a > svg { position: absolute; left: 0; color: var(--accent); opacity: 0; }
a:is(:hover, :focus-visible) > svg { opacity: 1; }
a:is(:hover, :focus-visible) .order { opacity: 0; }
.order { font-size: 12px; }
.name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.track { width: min(94%, 320px); height: 3px; margin-top: 7px; background: var(--paper); border-radius: 2px; }
.track > div { background: var(--bar-color, color-mix(in srgb, var(--accent) 76%, white)); border-radius: inherit; height: 100%; }
.count { font-weight: 550; }
.count + span { font-size: 13px; color: var(--muted); }
.count + .up { color: #16725e; }
.count + .down { color: #9c523c; }
p { padding: 28px 0; font-size: 13px; text-align: center; }
@container (max-width: 430px) {
  .columns, a { --tracks: 15px minmax(0, 1fr) 48px; column-gap: 8px; }
  .comparable :is(.columns, a) { grid-template-columns: var(--tracks) 58px; }
  h2 { font-size: 16px; }
  a { font-size: 13px; }
  .count + span { font-size: 12px; }
}
@container (max-width: 305px) {
  small { display: none; }
}
</style>
