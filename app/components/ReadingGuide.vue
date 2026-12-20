<script setup lang="ts">
import { ArrowUp, BookOpen, Maximize, Minimize } from '@lucide/vue'
import ChapterGuide from './ChapterGuide.vue'
import type { Chapter } from '~/utils/markdown'

const props = defineProps<{ chapters: Chapter[], postId: string, preview?: boolean }>()
const focus = defineModel<boolean>('focus', { required: true })
const size = defineModel<number>('size', { required: true })
const guide = ref<InstanceType<typeof ChapterGuide>>()
const active = ref('')
const progress = ref(0)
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
  inset = window.matchMedia('(max-width: 1000px)').matches ? guide.value!.root!.offsetHeight : 0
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
  active.value = (bottom && scrollY > 0 ? sections.at(-1) : current)?.id || ''
}

function load(key: string) {
  try { return Number(localStorage.getItem(key)) }
  catch { return 0 }
}

function save(key: string, value: number) {
  if (props.preview) return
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
    focus.value = !focus.value
  }
  await nextTick()
  if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - before)
  measure()
}

function escape(event: KeyboardEvent) {
  if (event.key === 'Escape' && focus.value && !document.querySelector('dialog[open], :popover-open')) adjust(0)
}

watch(() => props.chapters, measure, { flush: 'post' })

onMounted(() => {
  article = guide.value!.root!.closest('article')!
  size.value = load(fontKey)
  if (!props.preview && !location.hash) resumeAt.value = load(bookmark)
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(article)
  window.addEventListener('scroll', track, { passive: true })
  window.addEventListener('resize', measure)
  window.addEventListener('keydown', escape)
  window.addEventListener('pagehide', remember)
})
onBeforeUnmount(() => {
  remember()
  observer.disconnect()
  window.removeEventListener('scroll', track)
  window.removeEventListener('resize', measure)
  window.removeEventListener('keydown', escape)
  window.removeEventListener('pagehide', remember)
})
</script>

<template>
  <ChapterGuide ref="guide" title="文章目录" :chapters="chapters" :active="active" :progress="progress" :compact="focus">
    <div class="controls">
      <button type="button" title="减小字号" aria-label="减小字号" :disabled="!guide || size <= -2" @click="adjust(-2)">A−</button>
      <button type="button" title="增大字号" aria-label="增大字号" :disabled="!guide || size >= 4" @click="adjust(2)">A+</button>
      <button class="focus-button" :disabled="!guide" :aria-pressed="focus" :aria-label="focus ? '退出专注阅读' : '专注阅读'"
        :title="focus ? '退出专注阅读 (Esc)' : '专注阅读'" @click="adjust(0)">
        <Minimize v-if="focus" :size="17" /><Maximize v-else :size="16" /><span>{{ focus ? '退出专注' : '专注' }}</span>
      </button>
      <ThemePicker compact />
      <button :disabled="!progress" aria-label="回到顶部" title="回到顶部" @click="moveTo(0)"><ArrowUp :size="17" /></button>
    </div>
    <Teleport v-if="resumeAt && progress < 5 && !focus" to="#reading-actions">
      <button class="resume" @click="moveTo(resumeAt)">
        <BookOpen :size="15" />继续上次阅读 · {{ Math.round(resumeAt) }}%
      </button>
    </Teleport>
  </ChapterGuide>
</template>

<style scoped>
.controls, button { display: flex; align-items: center; }
.controls { border-top: 1px solid var(--line); padding-top: 12px; margin-top: 16px; gap: 1px; flex-shrink: 0; }
button { font: 14px/1.5 var(--sans); min-width: 31px; min-height: 38px; gap: 5px; justify-content: center; border-radius: 4px; white-space: nowrap; }
button:not(:disabled):hover { background-color: var(--pale); }
.controls button:nth-child(2) { font-size: 16px; }
.controls .focus-button { margin-inline: auto; padding-inline: 2px; }
.resume { font-size: 13px; color: var(--accent); padding-inline: 6px; }
.compact .controls button:not(.focus-button) { display: none; }
@media (min-width: 1001px) {
  .compact .controls { margin: 0; padding: 0; border: none; gap: 8px; }
  .compact .focus-button { padding-inline: 12px; background: var(--glass); border: 1px solid var(--hairline); }
}
@media (1000px < width < 1080px) {
  .compact .controls { flex-direction: column; align-items: flex-end; }
}
@media (max-width: 1000px) {
  button { min-width: 42px; min-height: 44px; }
  .controls { margin: 0; padding: 0; border: none; }
}
@media (max-width: 470px) {
  .reader-guide:not(.compact) .focus-button span { display: none; }
  .compact .focus-button { padding-inline: 5px; font-size: 13px; }
  .controls { gap: 0; }
}
@media (max-width: 360px) {
  button { min-width: 36px; }
}
</style>
