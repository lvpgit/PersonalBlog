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
.desk-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: clamp(32px, 3.8vw, 52px) 0 30px; }
.heading { font-size: clamp(31px, 3.25vw, 45px); }
p { margin-top: 9px; color: var(--muted); font-size: 14px; }
:slotted(.primary) { white-space: nowrap; box-shadow: 0 4px 14px #194fde21; padding: 11px 20px; }
@media (max-width: 820px) {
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
