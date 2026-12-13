<script setup lang="ts">
import type { Article } from '~/utils/notebook'
import { renderMarkdown } from '~/utils/markdown'

const { projectById } = usePortfolio()
const props = defineProps<{ post: Article, preview?: boolean }>()
const project = computed(() => projectById(props.post.project))
const documentBody = computed(() => renderMarkdown(props.post.body))

async function copyCode(event: MouseEvent) {
  const node = event.target
  if (!(node instanceof HTMLButtonElement) || !node.hasAttribute('data-copy')) return
  const code = node.closest('.code-block')?.querySelector('code')
  if (!code) return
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
        <NuxtLink v-if="project && !preview" :to="'/projects/' + project.id">{{ project.name }} · 项目记录</NuxtLink>
        <span v-else>{{ project ? project.name + ' · 项目记录' : '技术笔记' }}</span>
        <time :datetime="post.date">{{ post.date.replaceAll('-', '.') }}</time>
        <span>约 {{ readMinutes(post.body) }} 分钟</span>
      </div>
      <h1>{{ post.title || '未命名文章' }}</h1>
      <p v-if="post.summary">{{ post.summary }}</p>
    </header>
    <details v-if="documentBody.headings.length > 1 && !preview" class="contents">
      <summary>文章目录</summary>
      <a v-for="h in documentBody.headings" :key="h.id" :href="'#' + h.id">{{ h.title }}</a>
    </details>
    <div class="prose" @click="copyCode" v-html="documentBody.html" />
    <nav v-if="!preview && post.tags.length" class="tags" aria-label="文章标签">
      <NuxtLink v-for="tag in post.tags" :key="tag" :to="{ path: '/articles', query: { tag } }">#{{ tag }}</NuxtLink>
    </nav>
  </article>
</template>

<style scoped>
article { min-width: 0; }
.article-heading { margin-bottom: 32px; }
.meta, .tags { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; color: var(--muted); font-size: 14px; }
.meta a, .meta span:first-child { color: var(--accent); }
.meta { overflow-wrap: anywhere; }
.meta a:hover, .tags a:hover, .contents a:hover { text-decoration: underline; text-underline-offset: 4px; }
h1 { font: 650 clamp(30px, 3.5vw, 48px)/1.4 var(--serif); margin-top: 15px; letter-spacing: -.025em; }
.article-heading p { color: var(--secondary); font: 400 18px/1.88 var(--sans); margin-top: 18px; }
.contents { font-size: 15px; border-block: 1px solid var(--line); padding: 13px 0; color: var(--secondary); margin-bottom: 32px; }
summary { cursor: pointer; font-weight: 500; }
.contents a { display: block; padding: 7px 0 0 20px; overflow-wrap: anywhere; }
.tags { margin-top: 42px; overflow-wrap: anywhere; }
@media (max-width: 700px) {
  .meta { font-size: 13px; gap: 6px 12px; }
  .article-heading p { font-size: 16px; }
  .article-heading, .contents { margin-bottom: 22px; }
}
</style>

<style>
.prose { font: 400 17px/2 var(--sans); color: #20334e; overflow-wrap: anywhere; }
.prose > * + * { margin-top: 1.05em; }
.prose :is(h1, h2, h3, h4) { margin: 1.6em 0 .56em; font: 650 1.45em/1.52 var(--serif); color: var(--ink); }
.prose :is(h3,h4) { font-size: 1.13em; }
.prose :is(h1,h2,h3,h4) + * { margin-top: 0; }
.prose > :first-child { margin-top: 0; }
.prose a { color: var(--accent); text-decoration: underline; text-underline-offset: .2em; }
.prose strong { color: var(--ink); }
.prose ul, .prose ol { padding-inline-start: 1.45em; }
.prose li + li { margin-top: .42em; }
.prose li::marker { color: var(--accent); }
.prose blockquote { color: var(--secondary); border-left: 3px solid #7095f1; padding: .5em 1.08em; }
.prose img { border-radius: 8px; margin: auto; }
.prose hr { height: 1px; background: var(--line); border: 0; }
.prose .table-scroll { overflow-x: auto; }
.prose table { width: 100%; border-collapse: collapse; font-size: .94em; text-align: left; }
.prose th, .prose td { padding: 7px 14px; border: 1px solid var(--line); }
.prose th { background-color: #e9f0fc; }
.prose :not(pre) > code { padding: 2px 5px; color: #244dac; background: #e9effc; border-radius: 4px; font: .91em var(--mono); }
.prose pre { overflow: auto; padding: 18px 20px; background: #edf3fc; border-radius: 10px; line-height: 1.7; }
.prose pre code { font: 14px/1.8 var(--mono); }
.prose .code-block { background: #edf3fc; border: 1px solid #dce5f3; border-radius: 12px; }
.prose .code-block pre { padding-top: 9px; }
.prose .code-label { display: flex; justify-content: space-between; align-items: center; padding: 10px 18px 0; gap: 12px; color: var(--secondary); font: 13px/1.5 var(--mono); text-transform: uppercase; }
.prose .code-label button { font: 13px/1.6 var(--sans); white-space: nowrap; padding: 5px 0; }
.prose .hljs-keyword, .prose .hljs-literal, .prose .hljs-attr { color: #234ec0; }
.prose .hljs-title, .prose .hljs-type, .prose .hljs-name { color: #773c9b; }
.prose .hljs-number, .prose .hljs-params { color: #95400e; }
.prose .hljs-comment { color: #5b6f89; }
.prose .hljs-string, .prose .hljs-built_in { color: #026453; }
@media (max-width: 700px) {
  .prose { font-size: 16px; line-height: 1.9; }
  .prose pre { padding: 13px; }
  .prose .code-label { padding: 8px 13px 0; }
  .prose pre code { font-size: 13px; }
}
</style>
