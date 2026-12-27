<script setup lang="ts">
import { ChevronRight, Search } from '@lucide/vue'

const props = defineProps<{ title?: string, label: string, placeholder: string }>()
const search = defineModel<string>({ required: true })
const searchBox = ref<HTMLInputElement>()

function focusSearch(event: KeyboardEvent) {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || document.querySelector('dialog[open]')) return
  if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select')) return
  event.preventDefault()
  searchBox.value?.focus()
}
if (props.title) {
  onMounted(() => window.addEventListener('keydown', focusSearch))
  onUnmounted(() => window.removeEventListener('keydown', focusSearch))
}
</script>

<template>
  <div v-if="title" class="crumb">写作台 <ChevronRight :size="14" /><strong>{{ title }}</strong></div>
  <label class="lookup" :class="{ blank: !search, inline: !title }">
    <Search :size="16" /><input ref="searchBox" v-model="search" maxlength="120" type="search" :aria-label="label"
      :aria-keyshortcuts="title ? '/' : undefined" :placeholder="placeholder">
    <span v-if="!search">{{ label }}</span>
    <kbd v-if="title && !search">/</kbd>
  </label>
</template>

<style scoped>
.crumb, .lookup { display: flex; align-items: center; }
.crumb { grid-area: crumb; gap: 12px; height: 64px; font-size: 13px; color: var(--muted); }
.crumb::before { content: ''; position: absolute; inset: 63px 0 auto; border-top: 1px solid var(--line); }
.crumb strong { color: var(--ink); font-weight: 550; }
.lookup { grid-area: lookup; justify-self: end; width: 264px; min-width: 0; gap: 9px; color: var(--muted); padding: 0 11px; height: 36px; border: 1px solid var(--line); font-size: 13px; background: var(--paper); border-radius: 8px; }
.lookup input { flex: 1; width: 0; padding: 0; outline: 0; border: none; background: transparent; color: var(--ink); }
.lookup > span { display: none; }
.lookup kbd { border: 1px solid var(--line); background: white; border-radius: 4px; font: 12px/17px var(--mono); width: 18px; text-align: center; }
.lookup:focus-within { border-color: var(--accent); background: white; }
.lookup.inline { width: 100%; }
@media (max-width: 1000px) {
  .crumb, .lookup kbd { display: none; }
  .lookup { width: 100%; }
}
@container (max-width: 760px) {
  .lookup { height: 38px; padding: 0 10px; gap: 6px; }
  .lookup input { font-size: 16px; }
  .lookup input::placeholder { font-size: 13px; }
}
@container (max-width: 440px) {
  .lookup { position: relative; }
  .lookup input::placeholder { color: transparent; }
  .lookup.blank:not(:focus-within) > span { display: inline; position: absolute; left: 34px; pointer-events: none; }
}
</style>
