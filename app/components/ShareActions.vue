<script setup lang="ts">
import { Check, Link2, Share2 } from '@lucide/vue'

const props = defineProps<{ url: string, title: string }>()
const nativeShare = ref(false)
const copied = ref('')
const manual = ref('')
const address = ref<HTMLInputElement>()
let timer: number

onMounted(() => { nativeShare.value = typeof navigator.share === 'function' })
onBeforeUnmount(() => clearTimeout(timer))

async function copy(anchor?: string) {
  const url = anchor ? props.url + '#' + encodeURIComponent(anchor) : props.url
  try {
    await navigator.clipboard.writeText(url)
    copied.value = anchor ? 'section' : 'page'
    clearTimeout(timer)
    timer = window.setTimeout(() => { copied.value = '' }, 2000)
  } catch {
    manual.value = url
  }
}

async function share() {
  try {
    await navigator.share({ title: props.title, url: props.url })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) manual.value = props.url
  }
}

defineExpose({ copy })
</script>

<template>
  <div class="share-actions">
    <button type="button" :class="{ copied: copied === 'page' }" aria-label="复制链接" title="复制链接" @click="copy()">
      <component :is="copied === 'page' ? Check : Link2" :size="17" />
      <span aria-live="polite">{{ copied === 'page' ? '复制成功' : '复制链接' }}</span>
    </button>
    <button v-if="nativeShare" type="button" title="分享" @click="share"><Share2 :size="16" /><span>分享</span></button>
    <Teleport v-if="manual || copied === 'section'" to="body">
      <ShowcaseDialog v-if="manual" title="请手动复制链接" @close="manual = ''">
        <input ref="address" readonly autofocus aria-label="页面链接" :value="manual" @focus="address?.select()" @click="address?.select()">
      </ShowcaseDialog>
      <span v-else class="copy-note" role="status"><Check :size="16" />已复制小节链接</span>
    </Teleport>
  </div>
</template>

<style scoped>
.share-actions, button { display: inline-flex; align-items: center; }
.share-actions { gap: 18px; color: var(--muted); }
button { gap: 6px; font-size: 14px; min-height: 40px; white-space: nowrap; }
.copied { color: var(--accent); }
.copy-note {
  position: fixed; bottom: max(30px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); z-index: 5;
  display: flex; align-items: center; gap: 7px; padding: 9px 17px; border-radius: 5px;
  font: 450 14px/1.6 var(--sans); color: var(--paper); background: var(--ink); white-space: nowrap; pointer-events: none;
}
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
