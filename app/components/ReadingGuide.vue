<script setup lang="ts">
import { ArrowUp, BookOpen, Maximize, Minimize } from '@lucide/vue'
import ChapterGuide from './ChapterGuide.vue'
import type { ArticleNavigation } from '~/utils/notebook'
import type { Chapter } from '~/utils/markdown'
import { readingInset, readingPosition, readSetting, rememberReading, saveSetting } from '~/utils/reading'

const props = defineProps<{
  chapters: Chapter[]
  postId: string
  seriesId?: string
  series?: ArticleNavigation['series']
  preview?: boolean
}>()
const seriesPosition = computed(() => {
  if (!props.preview && props.seriesId && props.series) return props.series.number + '/' + props.series.total
})
const focus = defineModel<boolean>('focus', { required: true })
const size = defineModel<number>('size', { required: true })
const router = useRouter()
const typesetting = inject(typesettingKey)
const guide = ref<InstanceType<typeof ChapterGuide>>()
const active = ref('')
const progress = ref(0)
const resumeAt = ref(0)
const fontKey = 'personal-blog:font'
let article: HTMLElement
let sections: { id: string, anchor: string, top: number }[]
let observer: ResizeObserver
let distance = 0
let inset = 0
let exactProgress = 0
let lastSaved = 0

function measure() {
  distance = Math.max(0, article.getBoundingClientRect().bottom + scrollY - innerHeight + 24)
  inset = readingInset()
  sections = [...article.querySelectorAll('.prose :is(h2,h3)[id]')].map(el => ({
    id: el.id, top: el.getBoundingClientRect().top + scrollY,
    anchor: encodeURIComponent(el.querySelector('.section-copy')?.id || ''),
  }))
  track()
}

function linkedSection() {
  const hash = location.hash.slice(1)
  return hash && sections.find(section => section.id === hash || section.anchor === hash)
}

function openSection() {
  const section = linkedSection()
  if (!section) return track()
  const heading = document.getElementById(section.id)!
  locate(() => {
    heading.scrollIntoView({ behavior: 'instant' })
    measure()
  })
}

function track() {
  // 只对显示值取整。长文的 1% 可能跨过好几个段落。
  exactProgress = distance ? Math.min(100, 100 * scrollY / distance) : 100
  progress.value = Math.round(exactProgress)
  const current = sections.findLast(section => section.top <= scrollY + inset + 48)
  const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2
  // 短文末尾可能有多个小节同时可见，跳转时优先标出指定的小节。
  const target = bottom && linkedSection()
  active.value = target && target.top >= scrollY + inset ? target.id : (bottom && scrollY > 0 ? sections.at(-1) : current)?.id || ''
}

function remember() {
  if (props.preview || !scrollY || lastSaved === exactProgress) return
  rememberReading(props.postId, exactProgress, props.seriesId)
  lastSaved = exactProgress
}

function saveOnHide() {
  if (document.hidden) remember()
}

function refreshBookmark() {
  const saved = readingPosition(props.postId)
  resumeAt.value = saved < 100 ? saved : 0
}

function backToTop() {
  remember()
  if (!props.preview && !location.hash) refreshBookmark()
  window.scrollTo({ top: 0, behavior: 'instant' })
}

function resume() {
  const position = resumeAt.value
  locate(() => {
    measure()
    window.scrollTo({ top: distance * position / 100, behavior: 'instant' })
  })
}

function openMatch() {
  const word = history.state?.findText
  if (!word || props.preview || router.currentRoute.value.path !== '/articles/' + props.postId) return
  history.replaceState({ ...history.state, findText: null }, '')
  CSS.highlights?.delete('article-match')
  const range = articleMatch(article.querySelector('.prose')!, word)
  if (!range) return window.scrollTo({ top: 0, behavior: 'instant' })
  const parent = range.startContainer.parentElement!
  parent.closest('.code-block.folded')?.querySelector<HTMLButtonElement>('button[data-fold]')?.click()
  parent.closest('.diagram')?.querySelector<HTMLButtonElement>('[data-source][aria-pressed=false]')?.click()
  if (CSS.highlights) CSS.highlights.set('article-match', new Highlight(range))
  else window.getSelection()?.addRange(range)
  locate(() => {
    window.scrollBy({ top: range.getBoundingClientRect().top - Math.max(inset + 20, innerHeight / 3), behavior: 'instant' })
    measure()
    // 仅查看搜索命中时保留之前的阅读进度。
    lastSaved = exactProgress
  })
}

async function locate(jump: () => void) {
  jump()

  // 先定位，等配图和字体撑开正文后再校准。读者已经滚动时保留新位置。
  // 懒加载图片已预留宽高，等待视口外的图解码会让滚动锚定一直处于关闭状态。
  const pending = [...article.querySelectorAll('img')].filter(img => !img.complete && img.loading !== 'lazy')
  const ready = typesetting?.()
  if (!ready && !pending.length && document.fonts.status === 'loaded') return
  const top = scrollY
  article.style.overflowAnchor = 'none'
  await Promise.allSettled([ready, document.fonts.ready, ...pending.map(img => img.decode())])
  // 读完最终布局再恢复滚动锚定，否则浏览器可能先按图表高度移动视窗。
  if (article.isConnected && scrollY === top) jump()
  article.style.overflowAnchor = ''
}

// 专注模式会收起导航，按可阅读区域的上沿保持同一段落的位置。
async function adjust(step: number) {
  const anchor = scrollY ? [...article.querySelectorAll('.prose > *')].find(el => el.getBoundingClientRect().bottom > inset) : undefined
  const before = (anchor?.getBoundingClientRect().top ?? 0) - inset
  if (step) {
    const next = size.value + step
    size.value = next
    if (!props.preview) saveSetting(fontKey, next)
  } else {
    focus.value = !focus.value
  }
  await nextTick()
  if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - readingInset() - before)
  measure()
}

function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || document.querySelector('dialog[open], :popover-open')) return
  if (CSS.highlights?.delete('article-match')) return
  if (focus.value) adjust(0)
}

watch(() => props.chapters, measure, { flush: 'post' })
watch(router.currentRoute, openMatch, { flush: 'post' })

onMounted(() => {
  article = guide.value!.root!.closest('article')!
  size.value = Number(readSetting(fontKey))
  if (!props.preview && !location.hash) {
    refreshBookmark()
    window.addEventListener('storage', refreshBookmark)
    if (history.state?.findText) nextTick(openMatch)
    else if (history.state?.resumeReading) {
      // 只消费这次续读操作。刷新、前进和后退交还浏览器处理。
      history.replaceState({ ...history.state, resumeReading: false }, '')
      nextTick(resume)
    }
  }
  measure()
  if (location.hash) nextTick(openSection)
  observer = new ResizeObserver(measure)
  observer.observe(article)
  window.addEventListener('scroll', track, { passive: true })
  window.addEventListener('resize', measure)
  window.addEventListener('hashchange', openSection)
  window.addEventListener('keydown', escape)
  window.addEventListener('pagehide', remember)
  document.addEventListener('visibilitychange', saveOnHide)
})
onBeforeUnmount(() => {
  remember()
  CSS.highlights?.delete('article-match')
  observer.disconnect()
  window.removeEventListener('storage', refreshBookmark)
  window.removeEventListener('scroll', track)
  window.removeEventListener('resize', measure)
  window.removeEventListener('hashchange', openSection)
  window.removeEventListener('keydown', escape)
  window.removeEventListener('pagehide', remember)
  document.removeEventListener('visibilitychange', saveOnHide)
})
</script>

<template>
  <ChapterGuide ref="guide" title="文章目录" :chapters="chapters" :active="active" :progress="progress" :compact="focus" :series-position="seriesPosition">
    <template v-if="seriesId && seriesPosition" #series="{ close, visible }">
      <SeriesOutline :key="seriesId" :series-id="seriesId" :post-id="postId" :visible="visible" @navigate="close" />
    </template>
    <div class="controls">
      <button type="button" title="减小字号" aria-label="减小字号" :disabled="!guide || size <= -2" @click="adjust(-2)">A−</button>
      <button type="button" title="增大字号" aria-label="增大字号" :disabled="!guide || size >= 4" @click="adjust(2)">A+</button>
      <button class="focus-button" :disabled="!guide" :aria-pressed="focus" :aria-label="focus ? '退出专注阅读' : '专注阅读'"
        :title="focus ? '退出专注阅读 (Esc)' : '专注阅读'" @click="adjust(0)">
        <Minimize v-if="focus" :size="17" /><Maximize v-else :size="16" /><span>{{ focus ? '退出专注' : '专注' }}</span>
      </button>
      <ThemePicker compact />
      <button :disabled="!progress" aria-label="回到顶部" title="回到顶部" @click="backToTop"><ArrowUp :size="17" /></button>
    </div>
    <Teleport v-if="resumeAt && progress < 5 && !focus" to="#reading-actions">
      <button class="resume" @click="resume">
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
@media (min-width: 1160px) {
  .resume { padding-inline: 0; }
  .resume svg { display: none; }
}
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
