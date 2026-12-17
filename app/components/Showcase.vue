<script setup lang="ts">
defineProps<{ portrait?: boolean, title: string, subtitle: string, image: string }>()
</script>

<template>
  <div class="showcase" :class="portrait ? 'portrait inner' : 'shell'">
    <header class="lead">
      <img v-if="image" :src="image" :alt="title + (portrait ? '的头像' : '项目封面')" class="provided">
      <slot name="art" />
      <div class="kicker"><slot name="kicker" /></div>
      <div class="title-line">
        <h1 class="heading">{{ title }}</h1>
        <span v-if="subtitle">{{ subtitle }}</span>
      </div>
      <div v-if="$slots.summary" class="summary"><slot name="summary" /></div>
      <slot name="meta" />
      <div v-if="$slots.links" class="links"><slot name="links" /></div>
    </header>
    <slot />
  </div>
</template>

<style scoped>
.shell { padding-block: clamp(24px, 2vw, 38px) 90px; }
.lead { display: flow-root; margin-bottom: 44px; overflow-wrap: anywhere; }
.provided { float: right; width: 34%; max-height: 260px; margin: 0 0 20px 6%; object-fit: contain; border-radius: 8px; }
.portrait .provided { width: clamp(88px, 13vw, 126px); aspect-ratio: 1; border-radius: 50%; object-fit: cover; }
.kicker, .links { display: flex; flex-wrap: wrap; align-items: center; }
.kicker { gap: 12px; color: var(--muted); font-size: 14px; }
.kicker :deep(em) { border-left: 1px solid var(--line); padding-left: 12px; font: normal 13px/1.2 var(--sans); }
.kicker :deep(a) { color: var(--muted); font-size: 14px; font-weight: 400; }
.kicker :deep(a:hover) { color: var(--accent); }
.kicker :deep(a:hover svg) { transform: translateX(-3px); }
.title-line { margin-block: 20px 16px; }
.summary { max-width: 40em; color: var(--secondary); font-size: 17px; line-height: 1.9; text-wrap: pretty; }
.links { gap: 8px 24px; margin-top: 17px; color: var(--secondary); }
.links > :slotted(a), .links > :slotted(button) { display: inline-flex; align-items: center; min-height: 34px; gap: 7px; font-size: 14px; }
.links :deep(.bright) { color: var(--accent); }
.links :deep(.bright:hover) { text-decoration: underline; text-underline-offset: 4px; }
@media (max-width: 700px) {
  .shell { padding-block: 10px 52px; }
  .kicker :deep(a), .links > :slotted(a), .links > :slotted(button) { min-height: 42px; }
  .lead { margin-bottom: 32px; }
  .provided { float: none; width: 100%; max-height: 210px; margin: 0 0 18px; }
  .portrait .provided { float: right; width: clamp(64px, 19vw, 88px); margin: 0 0 16px 16px; }
  .title-line { margin-block: 13px 16px; }
  .summary { font-size: 16px; clear: both; }
  .links { gap: 5px 16px; }
}
</style>
