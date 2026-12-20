<script setup lang="ts">
import { Check, Link2, Share2 } from '@lucide/vue'

const props = defineProps<{ url: string, title: string }>()
const nativeShare = ref(false)
const copied = ref(false)
const manual = ref(false)
const address = ref<HTMLInputElement>()
let timer: number

onMounted(() => { nativeShare.value = typeof navigator.share === 'function' })
onBeforeUnmount(() => clearTimeout(timer))

async function copy() {
  try {
    await navigator.clipboard.writeText(props.url)
    copied.value = true
    clearTimeout(timer)
    timer = window.setTimeout(() => { copied.value = false }, 2000)
  } catch {
    manual.value = true
  }
}

async function share() {
  try {
    await navigator.share({ title: props.title, url: props.url })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) manual.value = true
  }
}
</script>

<template>
  <div class="share-actions">
    <button type="button" :class="{ copied }" aria-label="复制链接" title="复制链接" @click="copy">
      <component :is="copied ? Check : Link2" :size="17" />
      <span aria-live="polite">{{ copied ? '复制成功' : '复制链接' }}</span>
    </button>
    <button v-if="nativeShare" type="button" title="分享" @click="share"><Share2 :size="16" /><span>分享</span></button>
    <ShowcaseDialog v-if="manual" title="请手动复制链接" @close="manual = false">
      <input ref="address" readonly autofocus aria-label="页面链接" :value="url" @focus="address?.select()" @click="address?.select()">
    </ShowcaseDialog>
  </div>
</template>

<style scoped>
.share-actions, button { display: inline-flex; align-items: center; }
.share-actions { gap: 18px; color: var(--muted); }
button { gap: 6px; font-size: 14px; min-height: 40px; white-space: nowrap; }
.copied { color: var(--accent); }
input {
  display: block; width: 100%; min-width: 0; padding: 11px 12px; font: 14px/1.6 var(--sans);
  color: var(--ink); background: var(--paper); border: 1px solid var(--line); border-radius: 7px;
}
@media (max-width: 700px) {
  .share-actions { gap: 14px; }
  button { min-height: 44px; font-size: 13px; }
  input { font-size: 16px; }
}
@media print { .share-actions { display: none; } }
</style>
