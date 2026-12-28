<script setup lang="ts">
defineProps<{
  title: string
  kind: string
  placeholder: string
  counts: Record<string, number>
  picking?: boolean
  refined?: boolean
  unavailable?: boolean
}>()
const emit = defineEmits<{ reset: [] }>()
const query = defineModel<string>({ required: true })
const filter = defineModel<string>('filter', { required: true })
</script>

<template>
  <div class="desk-collection" :class="{ picking }">
    <div class="collection-head">
      <DeskSearch v-model="query" :title="picking ? undefined : title" :label="'搜索' + kind" :placeholder="placeholder" />
      <div v-if="!picking" class="collection-heading">
        <div class="heading-row">
          <h1>{{ title }}</h1>
          <slot name="actions" />
        </div>
        <slot name="summary" />
      </div>
      <div class="tabs" role="group" :aria-label="kind === '图片' ? '按图片引用筛选' : '按' + kind + '状态筛选'">
        <button v-for="(count, name) in counts" :key="name" type="button" :aria-pressed="filter === name"
          @click="filter = name">{{ name }}<span>{{ count }}</span></button>
      </div>
      <div class="options"><slot name="tools" /></div>
    </div>
    <div class="collection-body">
      <slot name="notice" />
      <div v-if="!unavailable && !counts[filter] && (query.trim() || filter !== '全部' || refined)" class="empty">
        <slot name="empty">
          <h2>没有匹配的{{ kind }}</h2>
          <button type="button" class="secondary" @click="query = ''; filter = '全部'; emit('reset')">清除筛选</button>
        </slot>
      </div>
      <slot v-else-if="!unavailable" />
    </div>
    <slot name="dialogs" />
  </div>
</template>

<style scoped>
.desk-collection { position: relative; container: collection / inline-size; padding-bottom: 60px; }
.collection-head, .collection-body { width: min(var(--desk-width), 100% - var(--gutter) * 2); margin: auto; }
.collection-head {
  display: grid; align-items: center; grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'crumb lookup' 'heading heading' 'tabs options';
}
.heading-row, .tabs button, .options { display: flex; align-items: center; }
.collection-heading { grid-area: heading; }
.heading-row { gap: 10px; padding: 35px 0 27px; }
.heading-row h1 { font-size: 27px; font-weight: 650; letter-spacing: -.025em; margin-right: auto; }
:slotted(.primary) { min-height: 38px; padding: 7px 15px; border-radius: 8px; font-size: 13px; gap: 7px; }
.tabs { grid-area: tabs; gap: clamp(14px, 2cqi, 25px); }
.tabs button { gap: 6px; padding: 11px 0; font-size: 14px; }
.tabs span { font-size: 12px; font-variant-numeric: tabular-nums; }
.tabs [aria-pressed=true] { font-weight: 600; }
.options { grid-area: options; justify-self: end; gap: 12px; color: var(--muted); font-size: 13px; }
.collection-body { margin-top: 16px; }
.picking { padding: 0; }
.picking .collection-head, .picking .collection-body { width: 100%; }
.picking .collection-head { grid-template-areas: 'tabs lookup options'; grid-template-columns: minmax(0,1fr) 220px auto; column-gap: 12px; }
@container collection (max-width: 930px) {
  .picking .tabs { margin-bottom: 12px; }
  .picking .collection-head { grid-template-areas: 'tabs tabs' 'lookup options'; grid-template-columns: minmax(0, 1fr) auto; }
}
@media (max-width: 1000px) {
  .heading-row { padding-top: 22px; }
  .collection-head { grid-template-areas: 'heading heading' 'tabs tabs' 'lookup options'; }
  .desk-collection:not(.picking) .tabs { margin-bottom: 14px; }
  .desk-collection:not(.gallery) .options { display: none; }
  .gallery .options { margin-left: 10px; }
}
@container collection (max-width: 760px) {
  .heading-row { padding: 19px 0 9px; }
  .heading-row h1 { font-size: 22px; }
  :slotted(.primary) { min-height: 36px; padding: 6px 12px; }
  .picking .collection-head { gap: 0; }
  .tabs { gap: 22px; }
  .tabs button { font-size: 13px; gap: 5px; padding: 10px 0; }
  .collection-body { margin-top: 13px; }
  .collection-body:has(> .collection-list) { width: 100%; }
}
@container collection (max-width: 650px) {
  .gallery .collection-head { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'heading' 'tabs' 'lookup' 'options'; }
  .gallery.picking .collection-head { grid-template-areas: 'tabs' 'lookup' 'options'; }
  .gallery .options { margin: 6px 0 0; justify-self: stretch; }
  .gallery .collection-body { margin-top: 6px; }
}
@container collection (max-width: 500px) {
  .tabs { gap: 6px; justify-content: space-between; }
  .tabs span { font-size: 11px; }
  .tabs:has(button:nth-child(4)) { column-gap: 4px; }
}
@container collection (max-width: 365px) {
  .tabs:has(button:nth-child(4)) span { display: none; }
  .tabs button { gap: 3px; }
}
</style>

<style>
.collection-list > :is(header, article) { display: grid; grid-template-columns: var(--tracks); align-items: center; gap: 16px; padding: 18px 20px; }
.collection-list > header { font-size: 12px; color: var(--muted); background: var(--paper); border-radius: 11px 11px 0 0; padding-block: 11px; }
.collection-list > header span:last-child { text-align: right; padding-right: 10px; }
.collection-list > article { min-width: 0; border-top: 1px solid var(--hairline); transition: background-color .15s ease; }
.collection-list > article:hover { background-color: #f9fbfc; }
.collection-list > article:last-child { border-radius: 0 0 11px 11px; }
.collection-list .identity { min-width: 0; overflow-wrap: anywhere; }
.collection-list h2 { font-size: 16px; font-weight: 600; line-height: 1.55; }
.collection-list h2 svg { display: inline; vertical-align: middle; color: var(--muted); margin-left: 4px; }
.collection-list .description { color: var(--muted); margin-top: 4px; font-size: 13px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.collection-list .visibility, .collection-list .count-link { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; color: var(--secondary); }
.collection-list .visible { color: #16725e; }
.collection-list .count-link { min-height: 34px; justify-self: start; font-variant-numeric: tabular-nums; color: var(--accent); white-space: nowrap; gap: 4px; }
.collection-list .count-link svg { transition: transform .18s ease; }
.collection-list .count-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.collection-list .count-link:hover svg { transform: translateX(3px); }
.collection-list .row-actions { gap: 2px; }
.collection-list .row-action { padding-inline: 8px; font-size: 13px; }
.collection-list .row-action[aria-label] { width: 36px; }
.desk-collection .empty { font-size: 14px; }
.desk-collection .empty h2 { font-size: 18px; font-weight: 550; margin-bottom: 7px; color: var(--ink); }
@container collection (max-width: 1050px) {
  .collection-list > :is(header, article) { gap: 10px; padding-inline: 14px; }
  .collection-list .row-actions { gap: 0; }
}
@container collection (max-width: 760px) {
  .studio .sheets.collection-list { border-inline: none; border-radius: 0; }
  .collection-list > header { display: none; }
  .collection-list > article { gap: 6px 12px; padding: 15px var(--gutter) 10px; }
  .collection-list > article:first-of-type { border: 0; }
  .collection-list h2 { font-size: 15px; }
  .collection-list .description { font-size: 12px; }
  .collection-list .identity { grid-area: identity; }
  .collection-list .count-link { grid-area: count; }
  .collection-list .row-actions { grid-area: actions; margin-right: -9px; }
}
</style>
