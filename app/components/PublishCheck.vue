<script setup lang="ts">
import { ArrowUpRight, CircleAlert, CircleCheck, Globe, LockKeyhole, Send } from '@lucide/vue'
import type { Article } from '~/utils/notebook'
import type { ImageReport } from '~/utils/publication'

const props = defineProps<{ article: Article, report: ImageReport, hidden?: boolean, action: string }>()
defineEmits<{
  close: []
  edit: [field: 'title' | 'body' | 'summary', line?: number]
  publish: []
}>()
const missing = computed(() => !props.article.title ? 'title' : !props.article.body.trim() ? 'body' : undefined)
const problems = computed(() => props.report.problems)
</script>

<template>
  <ShowcaseDialog title="发布检查" class="publish-check" @close="$emit('close')">
    <section>
      <h2>{{ article.title || '未命名文章' }}</h2>
      <p class="visibility" :class="{ warning: hidden }">
        <template v-if="hidden"><LockKeyhole :size="14" />所属项目已隐藏，项目公开后访客才能阅读。</template>
        <template v-else><Globe :size="14" />发布后所有访客可见</template>
      </p>
      <div class="row" :class="{ required: missing }">
        <component :is="missing ? CircleAlert : CircleCheck" :size="18" />
        <h3>标题与正文</h3>
        <button v-if="missing" @click="$emit('edit', missing)">{{ missing === 'title' ? '填写标题' : '填写正文' }} <ArrowUpRight :size="15" /></button>
        <span v-else>已填写</span>
      </div>
      <div class="row" :class="{ warning: !article.summary }">
        <component :is="article.summary ? CircleCheck : CircleAlert" :size="18" />
        <h3>文章摘要</h3>
        <span v-if="article.summary">已填写</span>
        <template v-else>
          <button @click="$emit('edit', 'summary')">补充摘要 <ArrowUpRight :size="15" /></button>
          <p>摘要选填。留空时，分享卡片会取正文片段或文章标题。</p>
        </template>
      </div>
      <div class="row" :class="{ warning: problems.length }">
        <component :is="problems.length ? CircleAlert : CircleCheck" :size="18" />
        <h3>正文图片</h3>
        <span v-if="problems.length" class="warning">{{ problems.length }} 处待确认</span>
        <span v-else>{{ report.total ? report.total + ' 张均已加载' : '未使用图片' }}</span>
        <p v-if="problems.length">点击下方条目定位到正文。{{ problems.some(item => item.local) ? '本机图片请先上传，再替换路径。' : '请确认地址或稍后重试。' }}</p>
      </div>
      <ul v-if="problems.length">
        <li v-for="(issue, index) in problems" :key="index">
          <button @click="$emit('edit', 'body', issue.line)">
            <span>第 {{ issue.line }} 行</span>
            <strong>{{ issue.alt || (issue.src.startsWith('data:') ? '内嵌图片' : issue.src.split(/[?#]/)[0]) || '未命名图片' }}</strong>
            <span class="warning">{{ issue.issue }}</span><ArrowUpRight :size="15" />
          </button>
        </li>
      </ul>
    </section>
    <footer>
      <button class="secondary" @click="$emit('close')">返回编辑</button>
      <button class="primary" :disabled="!!missing" @click="$emit('publish')">
        <Send :size="15" />{{ problems.length ? '仍然发布' : action }}
      </button>
    </footer>
  </ShowcaseDialog>
</template>

<style scoped>
.publish-check[open] { display: flex; flex-direction: column; width: min(548px, 100% - 28px); max-height: calc(100dvh - 28px); overflow: hidden; }
h2 { font: 650 23px/1.5 var(--serif); }
.visibility, button, footer { display: flex; align-items: center; gap: 7px; }
.visibility, .row span, .row p { color: var(--muted); font-size: 13px; }
.visibility { margin: 7px 0 16px; }
section { min-height: 0; overflow-y: auto; scrollbar-width: thin; scroll-padding: 6px; border-bottom: 1px solid var(--line); }
.row { display: grid; grid-template-columns: auto 1fr auto; align-items: center; column-gap: 10px; padding: 12px 0; min-height: 56px; border-top: 1px solid var(--hairline); }
.row > svg { color: #17735b; }
.row h3 { font-size: 15px; font-weight: 550; color: var(--ink); }
.row p { grid-column: 2 / -1; margin-top: 4px; }
.row button { color: var(--accent); font-size: 14px; min-height: 34px; }
.row button:hover { text-decoration: underline; }
.required > svg { color: #ae332b; }
.warning, .row.warning > svg, .row span.warning { color: #895018; }
ul { padding: 0; list-style: none; margin-bottom: 16px; }
li button { width: 100%; text-align: left; font-size: 13px; min-height: 42px; gap: 10px; padding-inline: 8px; border-radius: 6px; }
li button:hover { background: var(--pale); }
li button:focus-visible { outline-offset: -2px; }
li span { color: var(--muted); flex: none; }
li strong { font-weight: 500; flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
footer { flex: none; justify-content: flex-end; gap: 12px; padding-top: 18px; }
@media (max-width: 520px) {
  h2 { font-size: 20px; }
  .row { min-height: 48px; padding: 9px 0; }
  .row p { margin-top: 2px; }
  li button { gap: 6px; padding: 0; min-height: 44px; }
  footer { gap: 8px; padding-top: 14px; }
  footer button { padding-inline: 12px; }
}
</style>
