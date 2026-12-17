<script setup lang="ts">
import type { Article } from '~/utils/notebook'
import { renderMarkdown } from '~/utils/markdown'

const { projectById, managedById } = usePortfolio()
const props = defineProps<{ post: Article, html?: string, preview?: boolean, projectName?: string | null, representative?: boolean }>()
const project = computed(() => (props.preview ? managedById : projectById)(props.post.project))
const content = computed(() => props.html ?? renderMarkdown(props.post.body).html)

const picture = shallowRef<HTMLImageElement>()
async function contentAction(event: MouseEvent) {
  const node = (event.target as Element).closest('button')
  if (!node) return
  if (node.hasAttribute('data-zoom')) {
    picture.value = node.querySelector('img')!
    return
  }
  const block = node.closest('.code-block')!
  if (node.hasAttribute('data-wrap')) {
    const wrapped = block.classList.toggle('wrapped')
    node.setAttribute('aria-pressed', String(wrapped))
    return
  }
  if (node.dataset.fold) {
    const folded = block.classList.toggle('folded')
    node.setAttribute('aria-expanded', String(!folded))
    node.textContent = folded ? '展开全部 ' + node.dataset.fold + ' 行' : '收起代码'
    if (folded && block.getBoundingClientRect().top < 0) block.scrollIntoView({ block: 'start' })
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
  setTimeout(() => { node.textContent = '复制代码' }, 2000)
}
</script>

<template>
  <article :class="{ 'draft-preview': preview }">
    <header class="article-heading">
      <div class="meta">
        <NuxtLink v-if="project && !preview" :to="'/projects/' + project.id">{{ project.name }} · {{ representative ? '代表文章' : '项目记录' }}</NuxtLink>
        <span v-else-if="projectName || project">{{ projectName || project?.name }} · 项目记录</span>
        <span v-else>技术笔记</span>
        <time :datetime="post.date">{{ post.date.replaceAll('-', '.') }}</time>
        <span>约 {{ readMinutes(post.body) }} 分钟</span>
      </div>
      <h1>{{ post.title || '未命名文章' }}</h1>
      <p v-if="post.summary">{{ post.summary }}</p>
    </header>
    <slot />
    <div class="prose" @click="contentAction" v-html="content" />
    <ImageViewer v-if="picture" :src="picture.src" :alt="picture.alt" @close="picture = undefined" />
    <nav v-if="!preview && post.tags.length" class="tags" aria-label="文章标签">
      <NuxtLink v-for="tag in post.tags" :key="tag" :to="{ path: '/articles', query: { tag } }">#{{ tag }}</NuxtLink>
    </nav>
  </article>
</template>

<style scoped>
article { min-width: 0; }
.article-heading { padding-bottom: 26px; margin-bottom: 32px; border-bottom: 1px solid var(--line); }
.meta, .tags { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; color: var(--muted); font-size: 14px; }
.meta a, .meta span:first-child { color: var(--accent); }
.meta { overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.meta > * + *::before { content: ''; display: inline-block; width: 3px; height: 3px; background: currentColor; opacity: .5; border-radius: 50%; margin-right: 12px; vertical-align: .25em; }
.meta a:hover, .tags a:hover { text-decoration: underline; text-underline-offset: 4px; }
h1 { font: 540 clamp(32px, 3vw, 40px)/1.45 var(--serif); margin-top: 14px; letter-spacing: -.012em; text-wrap: balance; }
.article-heading p { color: var(--muted); font: 400 17px/1.86 var(--sans); margin-top: 18px; }
.tags { margin-top: 42px; overflow-wrap: anywhere; }
@media (max-width: 700px) {
  .meta { font-size: 13px; gap: 4px 9px; }
  .meta > * + *::before { margin-right: 9px; }
  h1 { font-size: clamp(25px, 7.4vw, 32px); margin-top: 11px; }
  .article-heading p { font-size: 16px; margin-top: 12px; text-wrap: pretty; }
  .article-heading { padding-bottom: 21px; margin-bottom: 24px; }
}
</style>

<style>
.prose { font: 400 calc(17px + var(--text-offset, 0px))/1.91 var(--sans); color: var(--secondary); overflow-wrap: anywhere; }
.prose > * + * { margin-top: 1.15em; }
.prose :is(h1, h2, h3, h4, h5, h6) { margin: 1.68em 0 .7em; font: 540 1.36em/1.6 var(--serif); color: var(--ink); }
.prose h3 { font-size: 1.18em; }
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
  .prose .task-item > input { appearance: none; border: 1px solid #8398bb; border-radius: .22em; display: grid; place-items: center; }
  .prose .task-item > input:checked { border-color: var(--accent); background: var(--accent); }
  .prose .task-item > input:checked::after { content: ''; width: .24em; height: .48em; border: solid white; border-width: 0 .12em .12em 0; transform: translateY(-.05em) rotate(45deg); }
}
.prose blockquote { color: var(--secondary); border-left: 3px solid #7095f1; padding: .5em 1.08em; }
.prose img { border-radius: 8px; margin: auto; }
.prose hr { height: 1px; background: var(--line); border: 0; }
.prose .table-scroll { overflow-x: auto; }
.prose table { width: 100%; overflow-wrap: normal; border-collapse: collapse; font-size: .94em; text-align: left; }
.prose th, .prose td { padding: 9px 12px; border-bottom: 1px solid var(--line); }
.prose th { font-weight: 550; border-top: 1px solid var(--line); background: #f2f5fa; }
.prose :not(pre) > code { padding: 2px 5px; color: #244dac; background: #e9effc; border-radius: 4px; font: .91em var(--mono); }
.prose pre { overflow: auto; margin: 0; tab-size: 4; }
.prose .code-block {
  --code-pad: 18px; --code-size: 14px; --row: 1.8em;
  overflow: hidden; border-radius: 9px; background: #f4f7fb; border: 1px solid var(--line);
  color: #193253; scroll-margin-top: 65px;
}
.prose .code-label { display: flex; align-items: center; padding: 4px var(--code-pad); gap: 18px; border-bottom: 1px solid var(--line); }
.prose .code-label span { margin-right: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 12px/1.5 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: #34548a; }
.prose .code-block button { font: 13px/1.6 var(--sans); color: var(--secondary); min-height: 36px; white-space: nowrap; }
.prose .code-block button:focus-visible, .prose pre:focus-visible { outline-offset: -2px; }
.prose .code-block button:is(:hover, [aria-pressed=true]) { color: var(--accent); }
.prose .code-block pre { display: flex; padding: 1em var(--code-pad); font: var(--code-size)/var(--row) var(--mono); }
.prose .code-gutter { user-select: none; text-align: right; padding-right: 16px; margin-right: var(--code-pad); color: #7083a0; border-right: 1px solid #d2deef; }
.prose pre code { font: inherit; }
.prose .wrapped .code-gutter { display: none; }
.prose .wrapped code { white-space: pre-wrap; overflow-wrap: anywhere; min-width: 0; }
.prose .folded pre > * { max-height: calc(12 * var(--row)); overflow: clip; }
.prose [data-fold] { width: 100%; padding: 7px; border-top: 1px solid #d6e2f5; }
.prose .hljs-keyword, .prose .hljs-literal, .prose .hljs-attr { color: #234ec0; }
.prose .hljs-title, .prose .hljs-type, .prose .hljs-name { color: #773c9b; }
.prose .hljs-number, .prose .hljs-params { color: #95400e; }
.prose .hljs-comment { color: #5b6f89; }
.prose .hljs-string, .prose .hljs-built_in { color: #026453; }
@media (max-width: 700px) {
  .prose { font-size: calc(16px + var(--text-offset, 0px)); line-height: 1.9; }
  .prose table { font-size: .92em; line-height: 1.65; }
  .prose th, .prose td { min-width: 4.25em; text-wrap: balance; padding: 9px 6px; }
  .prose th:first-child { min-width: 5em; }
  .prose .code-block { --code-pad: 12px; --code-size: 13px; }
  .prose .code-label { gap: 11px; }
  .prose .code-block button { min-height: 42px; }
  .prose .code-gutter { padding-right: 9px; }
}
</style>
