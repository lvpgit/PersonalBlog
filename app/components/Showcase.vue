<script setup lang="ts">
defineProps<{ portrait?: boolean, title: string, subtitle: string, image: string }>()
</script>

<template>
  <div class="showcase shell" :class="{ portrait }">
    <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
    <header class="lead" :class="{ paired: image || $slots.diagram, avatar: portrait && image }">
      <div class="intro">
        <div>
          <div class="kicker" :class="{ eyebrow: portrait }"><slot name="kicker" /></div>
          <div class="identity">
            <h1>{{ title }}</h1>
            <span v-if="subtitle">{{ subtitle }}</span>
          </div>
        </div>
        <div v-if="$slots.summary || $slots.meta || $slots.links" class="details">
          <div v-if="$slots.summary" class="summary"><slot name="summary" /></div>
          <slot name="meta" />
          <div v-if="$slots.links" class="links"><slot name="links" /></div>
        </div>
      </div>
      <img v-if="image" v-bind="responsiveImage(image, portrait ? '(max-width: 760px) 76px, 172px' : '(max-width: 760px) 91vw, min(45vw, 680px)')"
        :alt="title + (portrait ? '的头像' : '项目封面')" class="provided">
      <slot v-else name="diagram" />
    </header>
    <slot />
  </div>
</template>

<style scoped>
.showcase { padding-block: 28px 72px; }
.actions { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 28px; }
.actions :deep(.back) { margin: 0; }
.lead { margin-bottom: 38px; overflow-wrap: anywhere; }
.paired { display: grid; align-items: center; grid-template-columns: 46% minmax(0, 1fr); gap: 4%; }
.provided { width: 100%; max-height: 300px; object-fit: contain; border-radius: 6px; }
.kicker, .identity, .links { display: flex; flex-wrap: wrap; align-items: center; }
.kicker { gap: 12px; color: var(--accent); font: 600 14px/1.6 var(--serif); }
.kicker :deep(em) { border-left: 1px solid var(--rule); padding-left: 12px; font: normal 13px/1.2 var(--sans); color: var(--muted); letter-spacing: 0; }
.identity { align-items: baseline; gap: 6px 20px; margin-block: 13px 17px; }
h1 { font: 500 clamp(49px, 4.55vw, 68px)/1.22 Georgia, var(--serif); letter-spacing: -.03em; }
.identity span { font: 600 20px/1.6 var(--serif); color: var(--secondary); }
.summary { max-width: 41em; color: var(--secondary); font: 500 17px/1.95 var(--serif); text-wrap: pretty; }
.links { gap: 10px 22px; margin-top: 22px; color: var(--secondary); }
.links > :slotted(a), .links > :slotted(button) { display: inline-flex; align-items: center; min-height: 40px; gap: 7px; font-size: 14px; }
.portrait .identity { margin-block: 14px 10px; gap: 6px 18px; }
.portrait h1 { font: 650 clamp(44px, 4.2vw, 62px)/1.35 var(--serif); letter-spacing: .06em; }
.portrait .identity span { font: 400 16px/1.65 var(--sans); color: var(--muted); }
.portrait .summary { font: 400 16px/1.9 var(--sans); }
.portrait .avatar { grid-template-columns: minmax(0, 1fr) 26%; }
.avatar .provided { width: clamp(114px, 14vw, 172px); justify-self: center; aspect-ratio: 1; border-radius: 50%; object-fit: cover; }
@media (min-width: 761px) {
  .lead:not(.paired) { padding-block: 19px 8px; }
  .lead:not(.paired) .intro:has(.details) { display: grid; grid-template-columns: 46% minmax(0, 1fr); column-gap: 8%; align-items: center; }
  .lead:not(.paired) .identity { margin-bottom: 0; }
  .lead:not(.paired) .links:first-child { margin-top: 0; }
}
@media (max-width: 960px) {
  .paired { grid-template-columns: 52% minmax(0, 1fr); }
  .links { column-gap: 15px; }
}
@media (max-width: 760px) {
  .showcase { padding-block: 17px 42px; }
  .actions { padding-bottom: 16px; }
  .lead { display: flex; flex-direction: column; gap: 22px; margin-bottom: 25px; }
  .paired { align-items: stretch; }
  .identity, .portrait .identity { gap: 6px 13px; margin-block: 10px 13px; }
  h1 { font-size: 42px; }
  .identity span { font-size: 17px; }
  .summary, .portrait .summary { font-size: 15px; line-height: 1.88; }
  .links { margin-top: 16px; gap: 5px 16px; }
  .provided { max-height: 225px; }
  .portrait h1 { font-size: 40px; }
  .portrait .identity span { font-size: 14px; }
  .portrait .avatar { display: block; position: relative; }
  .avatar .identity { padding-right: 88px; min-height: 62px; align-content: center; }
  .avatar .provided { position: absolute; top: 19px; right: 0; width: 76px; }
}
</style>
