<script setup lang="ts">
import type { Experience } from '~/utils/portfolio'

const props = defineProps<{ items: Experience[] }>()
const rows = computed(() => props.items.map(item => {
  const education = item.type === 'EDUCATION'
  const school = education && item.organization
  const details = education ? [school && item.title, item.degree] : [item.organization, item.department]
  return { ...item, heading: school || item.title, details: details.filter(Boolean).join(' · ') }
}))
</script>

<template>
  <ol class="timeline">
    <li v-for="(item, index) in rows" :key="index">
      <span class="period">{{ item.period }}</span>
      <div>
        <h3>{{ item.heading }}<small v-if="item.details">{{ item.details }}</small></h3>
        <p v-if="item.description">{{ item.description }}</p>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.timeline { list-style: none; overflow-wrap: anywhere; padding: 0; margin-top: clamp(20px, 1.7vw, 28px); }
.timeline li { display: grid; grid-template-columns: clamp(147px, 12vw, 183px) minmax(0, 1fr); gap: clamp(23px, 2.1vw, 36px); }
.timeline li:not(:last-child) > div { padding-bottom: 25px; }
.period { font-variant-numeric: tabular-nums; color: var(--muted); font-size: 14px; line-height: 1.65; padding-top: 2px; text-wrap: pretty; }
.timeline li > div { position: relative; overflow-wrap: anywhere; }
.timeline li > div::before, .timeline li:not(:last-child) > div::after { position: absolute; content: ''; left: -20px; }
.timeline li:not(:last-child) > div::after { height: calc(100% - 12px); width: 1px; top: 21px; background: var(--line); }
.timeline li > div::before { border: 1.6px solid var(--muted); border-radius: 50%; width: 8px; height: 8px; box-sizing: border-box; transform: translateX(-3.5px); top: 11px; }
.timeline li:first-child > div::before { border-color: var(--accent); background: var(--accent); box-shadow: 0 0 0 5px var(--pale); }
.timeline h3 { display: flex; gap: 3px 12px; align-items: baseline; font-size: 18px; line-height: 1.5; flex-wrap: wrap; }
h3 small { font: 400 clamp(13px, 1vw, 16px)/1.3 var(--sans); color: var(--muted); letter-spacing: 0; }
.timeline li p { font-size: 15px; line-height: 1.72; margin-top: 8px; color: var(--secondary); text-wrap: pretty; white-space: pre-line; }
@media (max-width: 1230px) {
  .timeline li { grid-template-columns: 138px minmax(0, 1fr); gap: 24px; }
  h3 small { font-size: 13px; }
  .timeline li > div::before, .timeline li:not(:last-child) > div::after { left: -16px; }
}
@media (max-width: 1000px) {
  .timeline li { display: block; position: relative; padding-left: 22px; }
  .timeline li > div { position: static; }
  .period { display: block; padding: 0; margin-bottom: 5px; color: var(--secondary); }
  .timeline li > div::before, .timeline li:not(:last-child) > div::after { left: 5px; top: 7px; }
  .timeline li:not(:last-child) > div::after { top: 18px; }
  .timeline li p { margin-top: 5px; font-size: 14px; }
}
@media (min-width: 701px) and (max-width: 890px) {
  .timeline h3 { gap: 0 12px; }
  .timeline h3 small { font-size: 12px; }
}
@media (max-width: 700px) {
  .timeline { margin-top: 22px; }
  .timeline li > div::before { top: 8px; }
  .period { font-size: 13px; line-height: 1.65; }
  .timeline h3 { font-size: 16.5px; gap: 2px 12px; }
  .timeline li p { font-size: 14px; line-height: 1.75; margin-top: 4px; }
}
@media (max-width: 370px) {
  .timeline h3 { gap: 0 7px; }
}
.timeline.compact { margin: 0; }
.compact li { display: flow-root; padding-left: 0; }
.compact li + li { margin-top: 20px; }
.compact li:not(:last-child) > div { padding: 0; }
.compact li > div::before, .compact li:not(:last-child) > div::after { display: none; }
.compact .period { float: right; padding-top: 3px; max-width: 52%; margin: 0 0 3px 12px; color: var(--muted); font-size: 13px; }
.compact h3 { display: block; }
.compact h3 small { display: block; margin-top: 4px; color: var(--secondary); font-size: 14px; line-height: 1.6; }
.compact li p { font: 500 15px/1.85 var(--serif); margin-top: 7px; }
@media (max-width: 420px) {
  .compact .period { float: none; margin: 0 0 3px; max-width: none; }
}
@media print {
  .timeline li { display: grid; grid-template-columns: 132px 1fr; gap: 18px; padding: 0; break-inside: avoid; }
  .timeline li:not(:last-child) > div { padding-bottom: 14px; }
  .timeline li > div::before, .timeline li:not(:last-child) > div::after { display: none; }
}
</style>
