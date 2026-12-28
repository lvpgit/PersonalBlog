<script setup lang="ts">
import { Clock3 } from '@lucide/vue'
import type { Article } from '~/utils/notebook'
import type { Project } from '~/utils/portfolio'
import { renderMarkdown } from '~/utils/markdown'

const { managedById } = usePortfolio()
const emit = defineEmits<{ copySection: [anchor: string] }>()
const props = defineProps<{ post: Article, html?: string, preview?: boolean, project?: Project, projectName?: string | null, representative?: boolean }>()
const project = computed(() => props.preview ? managedById(props.post.project) : props.project)
const content = computed(() => props.html ?? renderMarkdown(props.post.body).html)

const prose = ref<HTMLElement>()
useTypesetting(prose, content)
const picture = shallowRef<HTMLImageElement>()
async function contentAction(event: MouseEvent) {
  const node = (event.target as Element).closest('button')
  if (!node) return
  if (node.matches('.section-copy')) return emit('copySection', node.id)
  if (node.hasAttribute('data-zoom')) {
    picture.value = node.querySelector('img')!
    return
  }
  const block = node.closest('.code-block, .diagram')!
  if (node.hasAttribute('data-source')) {
    const show = node.getAttribute('aria-pressed') !== 'true'
    node.setAttribute('aria-pressed', String(show))
    node.textContent = show ? '查看图表' : '查看源码'
    return
  }
  if (node.hasAttribute('data-wrap')) {
    const wrapped = block.classList.toggle('wrapped')
    node.setAttribute('aria-pressed', String(wrapped))
    return
  }
  if (node.dataset.fold) {
    const folded = block.classList.toggle('folded')
    node.setAttribute('aria-expanded', String(!folded))
    node.textContent = folded ? '展开全部 ' + node.dataset.fold + ' 行' : '收起代码'
    if (folded && block.getBoundingClientRect().top < parseFloat(getComputedStyle(block).scrollMarginTop)) {
      block.scrollIntoView({ block: 'start' })
    }
    return
  }
  const code = block.querySelector('code')!
  try {
    await navigator.clipboard.writeText(code.textContent || '')
    node.textContent = '已复制'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(code)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    node.textContent = '已选中，请手动复制'
  }
  setTimeout(() => { node.textContent = block.matches('.diagram') ? '复制源码' : '复制代码' }, 2000)
}
</script>

<template>
  <article :class="{ 'draft-preview': preview }">
    <header class="article-heading">
      <h1>{{ post.title || '未命名文章' }}</h1>
      <div class="meta">
        <time class="numerals" :datetime="post.date">{{ post.date.replaceAll('-', '.') }}</time>
        <NuxtLink v-if="project && !preview" :to="'/projects/' + project.id">{{ project.name }} · {{ representative ? '代表文章' : '项目记录' }}</NuxtLink>
        <span v-else-if="projectName || project">{{ projectName || project?.name }} · 项目记录</span>
        <span v-else>技术笔记</span>
        <span class="duration"><Clock3 :size="14" />{{ readMinutes(post.body) }} 分钟</span>
        <slot name="meta" />
      </div>
      <p v-if="post.summary">{{ post.summary }}</p>
    </header>
    <slot />
    <div ref="prose" class="prose" @click="contentAction" v-html="content" />
    <ImageViewer v-if="picture" :src="picture.src" :alt="picture.alt"
      :width="Number(picture.getAttribute('width')) || undefined" @close="picture = undefined" />
    <nav v-if="!preview && post.tags.length" class="tags" aria-label="文章标签">
      <NuxtLink v-for="tag in post.tags" :key="tag" :to="{ path: '/articles', query: { tag } }">#{{ tag }}</NuxtLink>
    </nav>
  </article>
</template>

<style scoped>
article { min-width: 0; overflow-wrap: anywhere; }
.article-heading { padding-bottom: 31px; margin-bottom: 38px; border-bottom: 1px solid var(--rule, var(--line)); }
h1 { font: 650 clamp(32px, 3vw, 42px)/1.45 var(--serif); letter-spacing: .01em; text-wrap: balance; }
.meta, .tags { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; color: var(--muted); font-size: 13.5px; }
.meta { margin-top: 18px; }
.meta time { font-size: 15px; }
.meta time::after { content: ''; display: inline-block; width: 19px; height: 1px; background: var(--rule, var(--line)); margin-left: 16px; vertical-align: middle; }
.duration { display: inline-flex; align-items: center; gap: 6px; }
.meta a:hover, .tags a:hover { text-decoration: underline; text-underline-offset: 4px; }
.article-heading p { color: var(--secondary); font: 500 16px/1.9 var(--serif); margin-top: 16px; max-width: 42em; text-wrap: pretty; }
.tags { margin-top: 42px; }
@media (max-width: 760px) {
  .meta { font-size: 12px; gap: 4px 11px; margin-top: 13px; }
  .meta time { font-size: 13px; }
  .meta time::after { margin-left: 11px; width: 14px; }
  .duration { gap: 4px; }
  h1 { font-size: clamp(24px, 7.25vw, 32px); }
  .article-heading p { font-size: 15px; margin-top: 12px; }
  .article-heading { padding-bottom: 21px; margin-bottom: 24px; }
}
</style>

<style>
.prose { font: 500 calc(18px + var(--text-offset, 0px))/2 var(--serif); color: var(--ink); overflow-wrap: anywhere; }
.prose ::highlight(article-match) { color: var(--panel); background-color: var(--accent); }
.prose > * + * { margin-top: 1.15em; }
.prose :is(h1, h2, h3, h4, h5, h6) { margin: 1.68em 0 .7em; font: 620 1.36em/1.6 var(--serif); color: var(--ink); }
.prose h2 { position: relative; }
.prose h2::before { content: ''; display: block; width: .29em; height: .29em; transform: rotate(45deg); position: absolute; left: -.68em; top: .66em; background: var(--accent); }
.prose h3 { font-size: 1.18em; }
.prose :is(h2, h3):has(.section-copy) { position: relative; padding-right: 40px; }
.prose .section-copy {
  position: absolute; right: 0; top: 0; width: 38px; height: 1.6em; min-height: 36px;
  color: var(--muted); border-radius: 4px;
}
.section-copy::before { content: '#'; font: 400 18px/1 var(--mono); }
.prose .section-copy:is(:hover, :focus-visible, :target) { background: var(--pale); color: var(--accent); }
.prose :is(h2, h3):has(.section-copy:target) { color: var(--accent); }
@media (hover: hover) {
  .prose :is(h2, h3):not(:hover, :focus-within) .section-copy:not(:target) { opacity: .78; }
}
@media print { .prose .section-copy { display: none; } }
.prose h4 { font-size: 1.08em; }
.prose :is(h5, h6) { font: 600 1em/1.65 var(--sans); }
.prose h6 { color: var(--secondary); }
.prose :is(h1, h2, h3, h4, h5, h6) + * { margin-top: 0; }
.prose > :first-child { margin-top: 0; }
.prose a { color: var(--accent); text-decoration: underline; text-underline-offset: .2em; }
.prose strong { color: var(--ink); }
.prose ul, .prose ol { padding-inline-start: 1.45em; }
.prose li + li { margin-top: .42em; }
.prose li::marker { color: var(--accent); }
.prose li.task-item { position: relative; list-style: none; }
.prose .task-item > input { position: absolute; top: .47em; left: -1.37em; margin: 0; width: 1em; height: 1em; }
@media (forced-colors: none) {
  .prose .task-item > input { appearance: none; border: 1px solid var(--muted); border-radius: .22em; display: grid; place-items: center; }
  .prose .task-item > input:checked { border-color: var(--accent); background: var(--accent); }
  .prose .task-item > input:checked::after { content: ''; width: .24em; height: .48em; border: solid var(--on-accent); border-width: 0 .12em .12em 0; transform: translateY(-.05em) rotate(45deg); }
}
.prose blockquote { color: var(--secondary); border-left: 2px solid var(--accent); background: var(--pale); padding: .5em 1.08em; }
.prose .markdown-alert {
  --tone: var(--accent);
  padding: .8em 1.1em .9em; border-left: 3px solid var(--tone); border-radius: 0 6px 6px 0;
  background: color-mix(in srgb, var(--tone) 6%, transparent);
}
.prose .markdown-alert-tip { --tone: var(--syntax-string); }
.prose .markdown-alert-important { --tone: var(--syntax-keyword); }
.prose .markdown-alert-warning { --tone: var(--syntax-number); }
.prose .markdown-alert-caution { --tone: color-mix(in srgb, #d53839 72%, var(--ink)); }
.prose .markdown-alert-title { color: var(--tone); font: 600 .85em/1.65 var(--sans); letter-spacing: .06em; }
.prose .markdown-alert > * + * { margin-top: .45em; }
.prose .markdown-alert > .markdown-alert-title + * { margin-top: .2em; }
.prose .formula { max-width: 100%; overflow-x: auto; line-height: 1.5; }
.prose span.formula { display: inline-block; vertical-align: middle; }
.prose div.formula { text-align: center; padding-block: .45em; }
.prose .formula .katex { font-size: 1.08em; }
.prose .formula .katex-display { width: max-content; min-width: 100%; margin: 0; padding: .25em; }
.prose .formula.invalid { font: .9em/1.7 var(--mono); }
.prose .formula.invalid::after { content: '（公式语法有误）'; font: 13px var(--sans); color: var(--syntax-number); }
.prose .diagram {
  border: 1px solid var(--line); border-radius: 8px; overflow: hidden;
  background: var(--panel, white); font: 14px/1.6 var(--sans);
}
.prose .diagram figcaption {
  display: flex; align-items: center; gap: 16px; padding: 0 16px;
  border-bottom: 1px solid var(--hairline); color: var(--muted); font-size: 13px;
}
.prose .diagram figcaption span { margin-right: auto; font: 600 12px/1.6 var(--mono); text-transform: uppercase; letter-spacing: .07em; }
.prose .diagram figcaption button { min-height: 44px; white-space: nowrap; }
.prose .diagram.invalid figcaption span { font: 500 13px/1.6 var(--sans); letter-spacing: 0; color: var(--syntax-number); }
.prose .diagram pre { padding: 1em; font: 14px/1.8 var(--mono); }
.prose .diagram pre code { width: auto; white-space: pre-wrap; }
.prose .diagram [data-zoom] { width: 100%; padding: 22px 16px; }
.prose .diagram [data-zoom] span { opacity: 0; }
.prose .diagram [data-zoom]:is(:hover, :focus-visible) span { opacity: 1; }
@media (hover: none), (max-width: 760px) {
  .prose .diagram [data-zoom] { padding: 16px 12px 6px; }
  .prose .diagram [data-zoom] span { display: block; position: static; opacity: 1; margin-top: 6px; border: none; background: none; text-align: center; }
}
.prose .diagram:not(.ready) :is([data-source], [data-zoom]),
.prose .diagram:has([data-source][aria-pressed=true]) [data-zoom],
.prose .diagram.ready:has([data-source][aria-pressed=false]) pre { display: none; }
.prose img { border-radius: 8px; margin: auto; }
.prose img[width][height] { height: auto; }
.prose hr { height: 1px; background: var(--line); border: 0; }
.prose .table-scroll { overflow-x: auto; }
.prose table { width: 100%; overflow-wrap: normal; border-collapse: collapse; font-size: .94em; text-align: left; }
.prose th, .prose td { padding: 9px 12px; border-bottom: 1px solid var(--line); }
.prose th { font: 550 .93em/1.9 var(--sans); background: var(--pale); }
.prose :not(pre) > code { padding: 2px 5px; color: var(--accent); background: var(--pale); border-radius: 4px; font: .91em var(--mono); }
.prose pre { overflow: auto; margin: 0; tab-size: 4; }
.prose .code-block {
  --code-pad: 18px; --code-size: 14.5px; --row: 1.8em;
  overflow: hidden; border-radius: 5px; background: var(--code, #f4f7fb); border: 1px solid var(--line);
  color: var(--ink); scroll-margin-top: var(--anchor-gap, 65px);
}
.prose .code-label { display: flex; align-items: center; padding: 4px var(--code-pad); gap: 18px; border-bottom: 1px solid var(--line); }
.prose .code-label span { margin-right: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 12px/1.5 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--accent); }
.prose .code-block button { font: 13px/1.6 var(--sans); color: var(--secondary); min-height: 36px; white-space: nowrap; }
.prose .code-block button:focus-visible, .prose pre:focus-visible { outline-offset: -2px; }
.prose .code-block button:is(:hover, [aria-pressed=true]) { color: var(--accent); }
.prose .code-block pre { padding: 1em var(--code-pad); font: var(--code-size)/var(--row) var(--mono); }
.prose pre code { display: block; position: relative; padding-left: calc(var(--digits) + 2ch); min-width: 100%; width: max-content; font: inherit; }
.prose .line-no::before { font-style: normal; font-weight: 400; content: attr(data-n); position: absolute; left: 0; width: var(--digits); white-space: nowrap; text-align: right; color: var(--muted); user-select: none; }
.prose .wrapped code { white-space: pre-wrap; overflow-wrap: anywhere; width: auto; }
.prose .folded pre > * { max-height: calc(12 * var(--row)); overflow: clip; }
.prose [data-fold] { width: 100%; padding: 7px; border-top: 1px solid var(--line); }
.prose .hljs-keyword, .prose .hljs-literal, .prose .hljs-attr { color: var(--syntax-keyword); }
.prose .hljs-title, .prose .hljs-name { color: var(--syntax-function); }
.prose .hljs-number { color: var(--syntax-number); }
.prose .hljs-comment { color: var(--muted); }
.prose .hljs-type, .prose .hljs-string, .prose .hljs-built_in { color: var(--syntax-string); }
@media (max-width: 760px) {
  .prose { font-size: calc(16.5px + var(--text-offset, 0px)); line-height: 1.93; }
  .prose h2 { font-size: 1.24em; padding-left: .68em; }
  .prose h2::before { left: .03em; }
  .prose table { font-size: .92em; line-height: 1.65; }
  .prose th, .prose td { min-width: 4.25em; text-wrap: balance; padding: 9px 6px; }
  .prose th:first-child { min-width: 5em; }
  .prose .code-block { --code-pad: 12px; --code-size: 13px; }
  .prose .code-label { gap: 11px; }
  .prose .code-block button { min-height: 42px; }
  .prose pre code { padding-left: calc(var(--digits) + 1.5ch); }
}
@media (max-width: 360px) {
  .prose .code-block { --code-pad: 8px; --code-size: 12px; }
}
</style>
