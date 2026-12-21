<script setup lang="ts">
import type { Article, Entry, ManagedSeries } from '~/utils/notebook'

const props = defineProps<{ latest?: Entry, working: Article, series: ManagedSeries[] }>()
const emit = defineEmits<{ close: [], accept: [entry: Entry], keep: [version: number], copy: [] }>()
const { managedById } = usePortfolio()
const server = computed(() => props.latest?.draft ?? props.latest?.published)
const confirming = ref(false)

function side(post: Article, label: string) {
  return {
    post, label,
    project: post.project ? managedById(post.project)?.name ?? '原项目已删除' : '独立笔记',
    series: post.seriesId ? props.series.find(s => s.id === post.seriesId)?.name ?? '原专栏已删除' : undefined,
  }
}
</script>

<template>
  <ShowcaseDialog class="conflict" title="对比未同步修改" @close="emit('close')">
    <div class="scroll" tabindex="0" aria-label="未同步的差异">
      <template v-if="server && latest">
        <p>红色标出服务器原文，绿色标出本机修改。保留本机修改只会保存草稿，不会发布。</p>
        <RevisionDiff :before="side(server, latest.draft ? '服务器草稿' : '服务器发布稿')" :after="side(working, '本机修改')" />
      </template>
      <p v-else>这篇文章已被删除。可以将本机内容另存为一篇新草稿。</p>
      <p v-if="!working.title">请回到编辑器填写标题后再保存。</p>
    </div>
    <div class="choices">
      <button v-if="latest" class="server" @click="confirming = true">使用服务器版本</button>
      <button class="secondary" :disabled="!working.title" @click="emit('copy')">另存为新草稿</button>
      <button v-if="latest" class="primary" :disabled="!working.title" @click="emit('keep', latest.changedAt)">保留本机修改</button>
    </div>
    <ConfirmAction v-if="confirming && latest" action="使用服务器版本" :name="server!.title" :busy="false" danger
      @cancel="confirming = false" @confirm="emit('accept', latest)">
      将放弃当前编辑器中的修改和对应的本机暂存，服务器内容不变。
    </ConfirmAction>
  </ShowcaseDialog>
</template>

<style scoped>
.conflict[open] { display: flex; flex-direction: column; max-height: 92dvh; overflow: hidden; }
.conflict :deep(.bar), .choices { flex: none; }
.scroll { min-height: 0; overflow: auto; overscroll-behavior: contain; }
.scroll:focus-visible { outline-offset: -2px; }
p { font-size: 14px; line-height: 1.8; color: var(--secondary); margin-bottom: 18px; }
.choices { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 10px; padding-top: 18px; margin-top: 20px; border-top: 1px solid var(--line); }
.server { color: var(--secondary); margin-right: auto; padding-block: 9px; font-size: 14px; }
@media (max-width: 540px) {
  .choices { gap: 6px; margin-top: 12px; padding-top: 10px; }
  .choices button { flex: 1; white-space: nowrap; font-size: 13px; padding: 8px; }
  .choices .server { flex-basis: 100%; order: 1; }
}
</style>
