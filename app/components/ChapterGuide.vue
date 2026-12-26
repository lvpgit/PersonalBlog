<script setup lang="ts">
import { ChevronDown, List, X } from '@lucide/vue'

const props = defineProps<{
  title: string
  chapters: { id: string, title: string, level?: number }[]
  progress: number
  active?: string
  compact?: boolean
  seriesPosition?: string
}>()
const root = ref<HTMLElement>()
const toc = ref<HTMLElement>()
const panel = ref<HTMLDivElement | HTMLDialogElement>()
const mobile = ref(false)
const expanded = ref(false)
const seriesSelected = ref(false)
const seriesLoaded = ref(false)
const chapterTitle = computed(() => props.chapters.find(item => item.id === props.active)?.title)
const showSeries = computed(() => !!props.seriesPosition && (seriesSelected.value || !props.chapters.length))
const visible = computed(() => mobile.value ? expanded.value : !props.compact)
defineExpose({ root })

function open(series: boolean) {
  if (panel.value instanceof HTMLDialogElement) {
    seriesSelected.value = series
    expanded.value = true
    panel.value.showModal()
  }
}

function close() {
  if (panel.value instanceof HTMLDialogElement) panel.value.close()
}

onMounted(() => {
  const screen = window.matchMedia('(max-width: 1000px)')
  function resize() {
    close()
    expanded.value = false
    mobile.value = screen.matches
  }
  resize()
  screen.addEventListener('change', resize)
  onBeforeUnmount(() => screen.removeEventListener('change', resize))
})

watch([visible, showSeries, () => props.active, panel], () => {
  if (!visible.value || !panel.value) return
  if (showSeries.value) {
    seriesLoaded.value = true
    return
  }
  const list = toc.value
  const link = list?.querySelector<HTMLElement>('[aria-current]')
  if (list && link && (link.offsetTop < list.scrollTop || link.offsetTop + link.offsetHeight > list.scrollTop + list.clientHeight)) {
    list.scrollTop = link.offsetTop - list.clientHeight / 2
  }
}, { flush: 'post' })
</script>

<template>
  <aside ref="root" class="reader-guide" :class="{ compact, expanded }" :aria-label="$slots.default ? '阅读工具' : title">
    <div class="progress" role="progressbar" :aria-valuenow="progress" aria-label="阅读进度">
      <div :style="{ transform: 'scaleX(' + progress / 100 + ')' }" />
    </div>
    <div v-if="chapters.length || seriesPosition" class="mobile-title" :class="{ paired: seriesPosition }">
      <button v-if="chapters.length" type="button" class="toc-toggle" :disabled="!mobile" :aria-expanded="expanded && !showSeries"
        aria-label="目录" :title="chapterTitle || title" aria-controls="chapters" aria-haspopup="dialog" @click="open(false)">
        <List :size="16" /><span>{{ seriesPosition ? '目录' : chapterTitle || '目录' }}</span><ChevronDown v-if="!seriesPosition" :size="15" />
      </button>
      <button v-if="seriesPosition" type="button" class="series-toggle" :disabled="!mobile" :aria-expanded="expanded && showSeries"
        aria-label="专栏篇目" aria-controls="chapters" aria-haspopup="dialog" @click="open(true)">
        专栏<span>{{ seriesPosition }}</span>
      </button>
      <span class="percent" :class="{ named: chapterTitle || seriesPosition }">{{ progress }}%</span>
    </div>
    <component :is="mobile && (chapters.length || seriesPosition) ? 'dialog' : 'div'" id="chapters" ref="panel" class="guide-panel"
      :aria-label="seriesPosition ? '阅读目录' : title" @close="expanded = false" @click.self="close">
      <div class="panel-inner">
        <div class="guide-title">
          <div v-if="seriesPosition && chapters.length" class="switcher" role="group" aria-label="切换目录">
            <button type="button" :aria-pressed="!showSeries" @click="seriesSelected = false">本文目录</button>
            <button type="button" :aria-pressed="showSeries" @click="seriesSelected = true">专栏篇目</button>
          </div>
          <h2 v-else><List :size="16" />{{ seriesPosition ? '专栏篇目' : chapters.length ? title : '阅读进度' }}</h2>
          <span class="percent">{{ progress }}%</span>
          <button v-if="mobile && (chapters.length || seriesPosition)" type="button" autofocus aria-label="关闭目录" class="close" @click="close">
            <X :size="19" />
          </button>
        </div>
        <nav v-if="chapters.length" v-show="!showSeries" ref="toc" class="contents" :aria-label="title">
          <a v-for="chapter in chapters" :key="chapter.id" :href="'#' + chapter.id"
            :aria-current="(active || chapters[0]?.id) === chapter.id ? 'location' : undefined" :class="{ sub: chapter.level === 3 }"
            @click="close">{{ chapter.title }}</a>
        </nav>
        <div v-if="seriesLoaded && seriesPosition" v-show="showSeries">
          <slot name="series" :close="close" :visible="visible && showSeries" />
        </div>
      </div>
    </component>
    <slot />
  </aside>
</template>

<style scoped>
.reader-guide { position: sticky; top: calc(var(--nav-height) + 24px); align-self: start; min-width: 0; color: var(--secondary); z-index: 2; }
.progress { height: 3px; background: var(--pale); pointer-events: none; }
.progress div { height: 100%; transform-origin: left; background: var(--accent); }
.guide-panel { --outline-height: clamp(100px, 100dvh - var(--nav-height) - 200px, var(--list-limit, 100dvh)); }
.guide-title, h2, .switcher { display: flex; align-items: center; }
.guide-title { justify-content: space-between; min-height: 36px; margin-top: 17px; gap: 8px; }
h2 { color: var(--ink); font: 550 14px var(--sans); letter-spacing: .04em; gap: 9px; }
h2 svg { color: var(--accent); }
.percent { font: 13px var(--mono); color: var(--muted); }
.mobile-title { display: none; }
.switcher { gap: 14px; font-size: 14px; }
.switcher button { min-height: 36px; border-bottom: 2px solid transparent; }
.switcher button[aria-pressed=true] { font-weight: 560; color: var(--accent); border-color: currentColor; }
.contents { position: relative; margin: 13px 0 20px; overflow-y: auto; max-height: var(--outline-height); scrollbar-width: thin; counter-reset: chapter; }
.contents a { display: grid; grid-template-columns: 25px minmax(0, 1fr); align-items: baseline; padding: 9px 4px 9px 0; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.contents a:not(.sub)::before { counter-increment: chapter; content: counter(chapter, decimal-leading-zero); font: 12px var(--mono); }
.contents a:focus-visible { outline-offset: -2px; }
.contents .sub { display: block; padding: 7px 4px 7px 35px; font-size: 13px; }
.contents a[aria-current] { font-weight: 560; color: var(--accent); }
@media (min-width: 1001px) {
  .compact { position: fixed; right: 18px; top: 20px; }
  .compact :is(.guide-panel, .progress) { display: none; }
}
@media (max-width: 1000px) {
  .reader-guide {
    top: var(--nav-height); display: flex; align-items: center; justify-content: space-between; min-height: var(--tools-height); margin: 0 0 22px;
    background: color-mix(in srgb, var(--paper) 94%, transparent); backdrop-filter: blur(16px); border-block: 1px solid var(--line);
  }
  .progress { position: absolute; inset: -1px 0 auto; height: 2px; background: none; }
  .guide-title, .mobile-title { display: flex; align-items: center; min-width: 0; margin: 0; gap: 12px; }
  .percent { font-size: 12px; }
  .mobile-title button, .close { display: flex; align-items: center; min-width: 0; min-height: 44px; gap: 6px; font-size: 14px; color: var(--ink); }
  .toc-toggle span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .series-toggle span { color: var(--accent); font: 12px var(--mono); }
  .mobile-title + div.guide-panel, .guide-title h2 svg { display: none; }
  dialog.guide-panel {
    --outline-height: min(58dvh, 540px); width: min(100%, 680px); max-width: none; margin: auto auto 0;
    padding: 0; color: var(--secondary); background: var(--paper); border: none; border-radius: 15px 15px 0 0; overscroll-behavior: contain;
  }
  dialog::backdrop { background: rgb(15 26 36 / 32%); }
  dialog .panel-inner { padding: 6px 20px max(14px, env(safe-area-inset-bottom)); }
  dialog .guide-title { gap: 6px; border-bottom: 1px solid var(--line); }
  dialog .percent { margin-left: auto; }
  .switcher { gap: 20px; font-size: 15px; }
  .switcher button { min-height: 48px; }
  .close { justify-content: center; width: 44px; }
  .contents { margin: 6px 0 0; overscroll-behavior: contain; }
  .contents a { padding-block: 12px; }
  .contents .sub { padding-block: 11px; }
}
@media (max-width: 470px) {
  .mobile-title { gap: 8px; }
  .named, .reader-guide:has(.theme-picker) .toc-toggle svg:first-child { display: none; }
  .paired button { justify-content: center; min-width: 42px; }
  .paired { gap: 2px; }
}
@media (max-width: 389px) {
  .toc-toggle + .series-toggle span { display: none; }
}
</style>
