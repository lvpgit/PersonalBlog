<script setup lang="ts">
defineProps<{ title: string }>()
const gradient = useId()
</script>

<template>
  <div class="desk-heading">
    <div>
      <h1 class="heading">{{ title }}</h1>
      <p><slot name="caption" /></p>
    </div>
    <svg viewBox="0 -38 450 142" aria-hidden="true" preserveAspectRatio="none" fill="none" :stroke="'url(#' + gradient + ')'">
      <defs>
        <linearGradient :id="gradient">
          <stop stop-color="#618ff6" stop-opacity="0" />
          <stop offset=".34" stop-color="#488bfc" />
          <stop offset=".58" stop-color="#70c5ef" />
          <stop offset=".75" stop-color="#f6ab6b" />
          <stop offset="1" stop-color="#f6ab6b" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path v-for="i in 28" :key="i" :d="`M0 ${65 + i / 2} C135 ${42 - i * 3},155 ${113 + i * 2},247 ${47 - i} S355 ${91 + i * 1.9},450 ${43 - i / 2}`" />
    </svg>
    <slot />
  </div>
</template>

<style scoped>
.desk-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; position: relative; isolation: isolate; padding: clamp(34px, 4.5vw, 62px) 0 35px; }
.heading { font-size: clamp(31px, 3.25vw, 45px); }
p { margin-top: 9px; color: var(--muted); font-size: 14px; }
svg { pointer-events: none; z-index: -1; position: absolute; right: 12%; width: 43%; height: 75%; opacity: .5; stroke-width: .8; }
:slotted(.primary) { white-space: nowrap; box-shadow: 0 4px 14px #194fde21; padding: 11px 20px; }
@media (max-width: 820px) {
  svg { display: none; }
  .desk-heading { padding: 30px 0 22px; }
  :slotted(.primary) { padding: 9px 13px; gap: 6px; }
  p { font-size: 13px; }
}
@media (max-width: 500px) {
  .desk-heading { display: grid; grid-template-columns: 1fr auto; gap: 6px 10px; }
  .desk-heading > div { display: contents; }
  p { grid-row: 2; grid-column: 1 / -1; margin: 0; }
}
</style>
