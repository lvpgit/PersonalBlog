<script setup lang="ts">
import { ChevronDown, List } from '@lucide/vue'

const props = defineProps<{
  title: string
  chapters: { id: string, title: string, level?: number }[]
  progress: number
  active?: string
  compact?: boolean
}>()
const root = ref<HTMLElement>()
const toc = ref<HTMLElement>()
const toggle = ref<HTMLButtonElement>()
const expanded = ref(false)
const chapterTitle = computed(() => props.chapters.find(item => item.id === props.active)?.title)
defineExpose({ root })

function escape(event: KeyboardEvent) {
  if (!expanded.value) return
  event.stopPropagation()
  expanded.value = false
  toggle.value?.focus()
}

function outside(event: Event) {
  if (expanded.value && !(event.target as Element).closest('.toc-toggle, .contents')) expanded.value = false
}

watch([() => props.active, expanded, () => props.compact], () => {
  const list = toc.value
  const link = list?.querySelector<HTMLElement>('[aria-current]')
  if (list && link && (link.offsetTop < list.scrollTop || link.offsetTop + link.offsetHeight > list.scrollTop + list.clientHeight)) {
    list.scrollTop = link.offsetTop - list.clientHeight / 2
  }
}, { flush: 'post' })

onMounted(() => {
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('focusin', outside)
})
</script>

<template>
  <aside ref="root" class="reader-guide" :class="{ compact, expanded }" :aria-label="$slots.default ? '阅读工具' : title" @keydown.esc="escape">
    <div class="progress" role="progressbar" :aria-valuenow="progress" aria-label="阅读进度">
      <div :style="{ transform: 'scaleX(' + progress / 100 + ')' }" />
    </div>
    <div class="guide-title" :class="{ named: chapterTitle }">
      <h2><List :size="16" />{{ chapters.length ? title : '阅读进度' }}</h2>
      <button v-if="chapters.length" ref="toggle" class="toc-toggle" :disabled="!root" :aria-expanded="expanded" aria-controls="chapters"
        aria-label="目录" :title="chapterTitle || title" @click="expanded = !expanded">
        <List :size="16" /><span>{{ chapterTitle || '目录' }}</span><ChevronDown :size="15" />
      </button>
      <span class="percent">{{ progress }}%</span>
    </div>
    <nav v-if="chapters.length" id="chapters" ref="toc" class="contents" :aria-label="title">
      <a v-for="chapter in chapters" :key="chapter.id" :href="'#' + chapter.id"
        :aria-current="(active || chapters[0]?.id) === chapter.id ? 'location' : undefined" :class="{ sub: chapter.level === 3 }"
        @click="expanded = false">{{ chapter.title }}</a>
    </nav>
    <slot />
  </aside>
</template>

<style scoped>
.reader-guide { position: sticky; top: 36px; align-self: start; min-width: 0; color: var(--secondary); z-index: 2; }
.progress { height: 3px; background: var(--pale); pointer-events: none; }
.progress div { height: 100%; transform-origin: left; background: var(--accent); }
.guide-title, h2 { display: flex; align-items: center; }
.guide-title { gap: 15px; justify-content: space-between; min-height: 36px; margin-top: 17px; }
h2 { color: var(--ink); font: 550 14px var(--sans); letter-spacing: .04em; gap: 9px; }
h2 svg { color: var(--accent); }
.percent { font: 13px var(--mono); color: var(--muted); }
.toc-toggle { display: none; }
.contents { position: relative; margin: 13px 0 20px; overflow-y: auto; max-height: max(100px, 100dvh - 220px); scrollbar-width: thin; counter-reset: chapter; }
.contents a { display: grid; grid-template-columns: 25px minmax(0, 1fr); align-items: baseline; padding: 9px 4px 9px 0; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.contents a:not(.sub)::before { counter-increment: chapter; content: counter(chapter, decimal-leading-zero); font: 12px var(--mono); }
.contents a:focus-visible { outline-offset: -2px; }
.contents .sub { display: block; padding: 7px 4px 7px 35px; font-size: 13px; }
.contents a[aria-current] { font-weight: 560; color: var(--accent); }
@media (min-width: 1001px) {
  .compact { position: fixed; right: 18px; top: 20px; }
  .compact :is(.guide-title, .contents, .progress) { display: none; }
}
@media (max-width: 1000px) {
  .reader-guide {
    top: 0; display: flex; align-items: center; justify-content: space-between; min-height: 52px; margin: 0 0 22px;
    background: color-mix(in srgb, var(--paper) 94%, transparent); backdrop-filter: blur(16px); border-block: 1px solid var(--line);
  }
  .progress { position: absolute; inset: -1px 0 auto; height: 2px; background: none; }
  .guide-title { margin: 0; min-width: 0; gap: 12px; }
  h2:has(+ .toc-toggle), h2 svg { display: none; }
  .percent { font-size: 12px; }
  .toc-toggle { display: flex; align-items: center; min-width: 0; min-height: 44px; gap: 6px; font-size: 14px; color: var(--ink); }
  .toc-toggle span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .expanded .toc-toggle svg:last-child { transform: rotate(180deg); }
  .contents {
    display: none; position: absolute; inset: 100% 0 auto; padding: 8px 16px; margin: 0; max-height: 55dvh;
    background: var(--paper); border: 1px solid var(--line); border-radius: 0 0 6px 6px; box-shadow: 0 16px 32px #172f4214;
  }
  .expanded .contents { display: block; }
  .contents a { padding-block: 12px; }
}
@media (max-width: 470px) {
  .guide-title { gap: 8px; }
  .named .percent { display: none; }
  .named .toc-toggle svg:first-child, .reader-guide:has(.theme-picker) .toc-toggle svg:first-child { display: none; }
}
</style>
