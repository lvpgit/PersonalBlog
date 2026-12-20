<script setup lang="ts">
import { ArrowRight, Equal } from '@lucide/vue'
import { bodyChanges, changedFields } from '~/utils/articleDiff'
import type { Article } from '~/utils/notebook'

type Side = { post: Article, project: string, series?: string | null, label: string }
const props = defineProps<{ before: Side, after: Side }>()
const fields = computed(() => changedFields(props.before.post, props.after.post, props.before.project, props.after.project, props.before.series, props.after.series))
const changes = computed(() => bodyChanges(props.before.post.body, props.after.post.body))
</script>

<template>
  <div class="comparison">
    <div class="direction">
      <strong>{{ before.label }}</strong><ArrowRight :size="16" aria-label="变更为" /><strong>{{ after.label }}</strong>
      <span v-if="changes?.blocks.length" class="stats">
        <span class="plus">新增 {{ changes.added }} 行</span>
        <span class="minus">删除 {{ changes.removed }} 行</span>
      </span>
    </div>
    <dl v-if="fields.length">
      <div v-for="field in fields" :key="field.label">
        <dt>{{ field.label }}</dt>
        <dd class="minus"><span aria-label="修改前">−</span>{{ field.before || '未填写' }}</dd>
        <dd class="plus"><span aria-label="修改后">+</span>{{ field.after || '未填写' }}</dd>
      </div>
    </dl>

    <div v-if="!changes" class="large">
      <p>改动范围较大，可分别展开两份 Markdown 原文。</p>
      <details v-for="side in [before, after]" :key="side.label">
        <summary>{{ side.label }}</summary>
        <pre>{{ side.post.body }}</pre>
      </details>
    </div>
    <p v-else-if="!changes.blocks.length" class="unchanged">
      <Equal :size="17" />{{ fields.length ? '正文没有变化' : '两个版本的内容相同' }}
    </p>
    <div v-else class="patch" aria-label="正文改动">
      <div v-for="(block, index) in changes.blocks" :key="index" class="block">
        <div v-for="(line, i) in block" :key="i" class="line" :class="{ added: line.mark === '+', removed: line.mark === '-' }">
          <span>{{ line.before }}</span><span>{{ line.after }}</span>
          <b>{{ line.mark }}</b><code>{{ line.text }}</code>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.comparison { color: var(--ink); font-size: 14px; }
.direction, .stats, .unchanged { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.direction { padding-bottom: 18px; }
.direction svg, dt { color: var(--muted); }
strong { font-weight: 550; }
.stats { margin-left: auto; column-gap: 14px; font-size: 13px; }
.plus, .added { color: #146246; }
.minus, .removed { color: #a33c36; }
dl { margin-bottom: 22px; }
dl > div { border-block-start: 1px solid var(--line); display: grid; grid-template-columns: 84px 1fr; gap: 3px; padding: 12px 0; }
dt { grid-row: span 2; }
dd { display: flex; gap: 10px; white-space: pre-wrap; overflow-wrap: anywhere; min-width: 0; }
dd span { font: 15px/1.6 var(--mono); }
.unchanged { color: var(--muted); justify-content: center; padding: 44px 0; border-top: 1px solid var(--line); }
.block, details { border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
.block + .block, details { margin-top: 16px; }
.line { display: grid; grid-template-columns: 4em 4em 2.4em minmax(0,1fr); font: 13px/1.75 var(--mono); padding: 3px 10px 3px 0; }
.line span { border-right: 1px solid var(--hairline); text-align: right; padding-right: 7px; color: var(--muted); font-size: 12px; }
.line b { text-align: center; }
code, pre { font: 14px/1.75 var(--mono); overflow-wrap: anywhere; white-space: pre-wrap; tab-size: 4; }
.added { background: #eaf8f1; }
.removed { background: #fff0ee; }
.large p { color: var(--muted); }
summary { cursor: pointer; padding: 10px 15px; background: var(--paper); }
pre { padding: 15px; }
@media (max-width: 660px) {
  .stats { width: 100%; }
  .line { grid-template-columns: 3.2em 3.2em 1.5em minmax(0,1fr); font-size: 11px; padding-right: 6px; }
  .line span { font-size: 10px; padding-right: 4px; }
  dl > div { grid-template-columns: 64px 1fr; }
  code, pre { font-size: 13px; }
}
</style>
