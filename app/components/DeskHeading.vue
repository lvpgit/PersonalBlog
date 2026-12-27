<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <div class="desk-heading">
    <div>
      <h1 class="heading">{{ title }}</h1>
      <p><slot name="caption" /></p>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.desk-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 35px 0 26px; }
.heading { font: 650 27px/1.45 var(--sans); letter-spacing: -.025em; }
p { margin-top: 6px; color: var(--muted); font-size: 13px; }
p:empty { display: none; }
:slotted(.primary) { white-space: nowrap; padding: 8px 16px; }
@media (max-width: 820px) {
  .desk-heading { padding: 20px 0 18px; }
  .heading { font-size: 23px; }
  :slotted(.primary) { padding: 9px 13px; gap: 6px; }
  p { font-size: 13px; }
}
@media (max-width: 500px) {
  .desk-heading { display: grid; grid-template-columns: 1fr auto; gap: 6px 10px; }
  .desk-heading > div { display: contents; }
  p { grid-row: 2; grid-column: 1 / -1; margin: 0; }
}
</style>
