<script setup lang="ts">
import { ArrowUp, BookOpen, ChevronDown, ListTree, Maximize, Minimize } from '@lucide/vue'
import type { Chapter } from '~/utils/markdown'

const props = defineProps<{ chapters: Chapter[], postId: string }>()
const focus = defineModel<boolean>('focus', { required: true })
const size = defineModel<number>('size', { required: true })
const guide = ref<HTMLElement>()
const toc = ref<HTMLElement>()
const toggle = ref<HTMLButtonElement>()
const expanded = ref(false)
const active = ref('')
const progress = ref(0)
const inChapter = ref(false)
const chapterTitle = computed(() => inChapter.value ? props.chapters.find(item => item.id === active.value)?.title : '')
const resumeAt = ref(0)
const bookmark = 'personal-blog:reading:' + props.postId
const fontKey = 'personal-blog:font'
let article: HTMLElement
let sections: { id: string, top: number }[]
let observer: ResizeObserver
let distance = 0
let inset = 0
let exactProgress = 0

function measure() {
  distance = Math.max(0, article.getBoundingClientRect().bottom + scrollY - innerHeight + 24)
  inset = window.matchMedia('(max-width: 1000px)').matches ? guide.value!.offsetHeight : 0
  sections = [...article.querySelectorAll('.prose :is(h2,h3)[id]')].map(el => ({
    id: el.id, top: el.getBoundingClientRect().top + scrollY,
  }))
  track()
}

function track() {
  // 只对显示值取整。长文的 1% 可能跨过好几个段落。
  exactProgress = distance ? Math.min(100, 100 * scrollY / distance) : 100
  progress.value = Math.round(exactProgress)
  const current = sections.findLast(section => section.top <= scrollY + inset + 48)
  const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2
  inChapter.value = !!current || (bottom && scrollY > 0)
  active.value = (bottom && scrollY > 0 ? sections.at(-1) : current || sections[0])?.id || ''
}

function load(key: string) {
  try { return Number(localStorage.getItem(key)) }
  catch { return 0 }
}

function save(key: string, value: number) {
  try {
    if (value) localStorage.setItem(key, String(value))
    else localStorage.removeItem(key)
  } catch {
    // 禁用网站存储时，字号和进度仅在当前页生效。
  }
}

function remember() {
  if (progress.value >= 8) save(bookmark, progress.value < 95 ? exactProgress : 0)
}

function moveTo(percent: number) {
  expanded.value = false
  window.scrollTo({ top: distance * percent / 100, behavior: 'instant' })
}

// 调整字号和专注模式时，保持视窗内同一段落的位置。
async function adjust(step: number) {
  const anchor = scrollY ? [...article.querySelectorAll('.prose > *')].find(el => el.getBoundingClientRect().bottom > inset) : undefined
  const before = anchor?.getBoundingClientRect().top ?? 0
  if (step) {
    const next = size.value + step
    size.value = next
    save(fontKey, next)
  } else {
    expanded.value = false
    focus.value = !focus.value
  }
  await nextTick()
  if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - before)
  measure()
}

function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
  if (expanded.value) {
    expanded.value = false
    toggle.value?.focus()
  } else if (focus.value) adjust(0)
}

function outside(event: Event) {
  if (expanded.value && !(event.target as Element).closest('.toc-toggle, .contents')) expanded.value = false
}

watch(() => props.chapters, measure, { flush: 'post' })
watch([active, expanded, focus], () => {
  const link = toc.value?.querySelector<HTMLElement>('[aria-current]')
  if (!link || !toc.value) return
  const list = toc.value
  if (link.offsetTop < list.scrollTop || link.offsetTop + link.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = link.offsetTop - list.clientHeight / 2
  }
}, { flush: 'post' })

onMounted(() => {
  article = guide.value!.closest('article')!
  size.value = load(fontKey)
  if (!location.hash) resumeAt.value = load(bookmark)
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(article)
  window.addEventListener('scroll', track, { passive: true })
  window.addEventListener('resize', measure)
  window.addEventListener('keydown', escape)
  window.addEventListener('pagehide', remember)
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
})
onBeforeUnmount(() => {
  remember()
  observer.disconnect()
  window.removeEventListener('scroll', track)
  window.removeEventListener('resize', measure)
  window.removeEventListener('keydown', escape)
  window.removeEventListener('pagehide', remember)
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('focusin', outside)
})
</script>

<template>
  <aside ref="guide" class="reader-guide" :class="{ compact: focus, expanded }" aria-label="阅读工具">
    <div class="progress" role="progressbar" :aria-valuenow="progress" aria-label="阅读进度">
      <div :style="{ transform: 'scaleX(' + progress / 100 + ')' }" />
    </div>
    <div class="guide-title" :class="{ named: chapterTitle }">
      <h2><ListTree :size="17" />{{ chapters.length ? '文章目录' : '阅读进度' }}</h2>
      <button v-if="chapters.length" ref="toggle" class="toc-toggle" :disabled="!guide" :aria-expanded="expanded" aria-controls="chapters"
        aria-label="目录" :title="chapterTitle || '文章目录'" @click="expanded = !expanded">
        <span>{{ chapterTitle || '目录' }}</span><ChevronDown :size="16" />
      </button>
      <span class="percent">{{ progress }}%</span>
    </div>
    <nav v-if="chapters.length" id="chapters" ref="toc" class="contents" aria-label="文章目录">
      <a v-for="chapter in chapters" :key="chapter.id" :href="'#' + chapter.id"
        :aria-current="active === chapter.id ? 'location' : undefined" :class="{ sub: chapter.level === 3 }"
        @click="expanded = false">{{ chapter.title }}</a>
    </nav>
    <div class="controls">
      <button type="button" title="减小字号" aria-label="减小字号" :disabled="!guide || size <= -2" @click="adjust(-2)">A−</button>
      <button type="button" title="增大字号" aria-label="增大字号" :disabled="!guide || size >= 4" @click="adjust(2)">A+</button>
      <button class="focus-button" :disabled="!guide" :aria-pressed="focus" :aria-label="focus ? '退出专注阅读' : '专注阅读'"
        :title="focus ? '退出专注阅读 (Esc)' : '专注阅读'" @click="adjust(0)">
        <Minimize v-if="focus" :size="17" /><Maximize v-else :size="16" /><span>{{ focus ? '退出专注' : '专注阅读' }}</span>
      </button>
      <button :disabled="!progress" aria-label="回到顶部" title="回到顶部" @click="moveTo(0)"><ArrowUp :size="17" /></button>
    </div>
    <Teleport v-if="resumeAt && progress < 5 && !focus" to="#reading-actions">
      <button class="resume" @click="moveTo(resumeAt)">
        <BookOpen :size="15" />继续上次阅读 · {{ Math.round(resumeAt) }}%
      </button>
    </Teleport>
  </aside>
</template>

<style scoped>
.reader-guide { position: sticky; top: 44px; align-self: start; min-width: 0; color: var(--secondary); z-index: 2; }
.progress { position: fixed; inset: 0 0 auto; height: 3px; pointer-events: none; }
.progress div { height: 100%; transform-origin: left; background: linear-gradient(90deg, var(--accent), #7298e5 84%, #e7aa72); }
.guide-title, h2, .controls, button { display: flex; align-items: center; }
.guide-title { gap: 15px; justify-content: space-between; min-height: 36px; }
h2 { color: var(--ink); font: 560 16px var(--serif); letter-spacing: 0; gap: 9px; }
h2 svg { color: var(--accent); }
.percent { font-size: 14px; font-variant-numeric: tabular-nums; color: var(--muted); }
.toc-toggle { display: none; }
.contents { position: relative; margin: 17px 0 24px; border-left: 1px solid var(--line); overflow-y: auto; max-height: calc(100dvh - 248px); scrollbar-width: thin; }
.contents a { display: block; padding: 9px 8px 9px 18px; font-size: 14px; line-height: 1.55; overflow-wrap: anywhere; }
.contents a:focus-visible { outline-offset: -2px; }
.contents .sub { padding-left: 34px; font-size: 13px; }
.contents a[aria-current] { font-weight: 520; color: var(--accent); box-shadow: inset 2px 0; }
.controls { border-top: 1px solid var(--line); padding-top: 13px; margin-top: 16px; gap: 3px; }
button { font: 14px/1.5 var(--sans); min-width: 36px; min-height: 38px; gap: 6px; justify-content: center; border-radius: 7px; white-space: nowrap; }
button:not(:disabled):hover { background-color: #e7efff; }
.controls button:nth-child(2) { font-size: 16px; }
.controls .focus-button { margin-inline: auto; padding-inline: 4px; }
.resume { font-size: 13px; color: var(--accent); padding-inline: 6px; }
@media (min-width: 1001px) {
  .compact { position: fixed; right: 18px; top: 20px; }
  .compact :is(.guide-title, .contents, .controls button:not(.focus-button)) { display: none; }
  .compact .controls { margin: 0; padding: 0; border: none; }
  .compact .focus-button { padding-inline: 12px; background: var(--glass); border: 1px solid var(--hairline); }
}
@media (max-width: 1000px) {
  .reader-guide { top: 0; display: flex; align-items: center; justify-content: space-between; margin: 0 -6px 22px; padding: 3px 2px; background: #fafbfdf2; backdrop-filter: blur(16px); border-block: 1px solid var(--hairline); }
  .progress { position: absolute; height: 2px; }
  .guide-title { min-width: 0; gap: 10px; }
  h2 { font-size: 14px; margin-left: 4px; }
  h2:has(+ .toc-toggle), h2 svg { display: none; }
  .percent { font-size: 13px; }
  button { min-width: 42px; min-height: 44px; }
  .toc-toggle { display: flex; gap: 4px; padding: 0 4px; color: var(--accent); }
  .toc-toggle span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .expanded .toc-toggle svg { transform: rotate(180deg); }
  .controls { margin: 0; padding: 0; border: none; }
  .contents { display: none; position: absolute; inset: 100% 0 auto; padding: 8px; margin: 0; max-height: 55dvh; background: #fbfdff; border: 1px solid var(--line); border-radius: 0 0 13px 13px; box-shadow: 0 20px 45px #1e3d731f; }
  .expanded .contents { display: block; }
  .contents a { padding-block: 12px; }
  .compact { padding-block: 2px; background: #fbfcfef0; }
  .compact .controls button:not(.focus-button) { display: none; }
}
@media (max-width: 470px) {
  .controls .focus-button { padding: 0; }
  .reader-guide:not(.compact) .focus-button span { display: none; }
  .compact .focus-button { padding-inline: 5px; font-size: 13px; }
  .guide-title { gap: 4px; }
  .named .percent { display: none; }
  .controls { gap: 1px; }
}
@media (max-width: 360px) {
  button { min-width: 38px; }
  .guide-title { gap: 0; }
}
</style>
