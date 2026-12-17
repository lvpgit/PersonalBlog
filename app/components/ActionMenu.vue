<script setup lang="ts">
import { Ellipsis } from '@lucide/vue'

defineProps<{ label: string, disabled?: boolean }>()
const id = useId()
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()

function dismiss() {
  menu.value?.hidePopover()
}

function unlisten() {
  window.removeEventListener('scroll', dismiss)
  window.removeEventListener('resize', dismiss)
}

function place(event: Event) {
  if ((event as ToggleEvent).newState === 'closed') return unlisten()
  const { top, bottom, right } = trigger.value!.getBoundingClientRect()
  const above = innerHeight - bottom < menu.value!.scrollHeight + 16 && top > innerHeight - bottom
  Object.assign(menu.value!.style, {
    right: Math.max(10, document.documentElement.clientWidth - right) + 'px',
    top: above ? 'auto' : bottom + 4 + 'px',
    bottom: above ? innerHeight - top + 4 + 'px' : 'auto',
    maxHeight: Math.max(100, (above ? top : innerHeight - bottom) - 16) + 'px',
  })
  window.addEventListener('scroll', dismiss)
  window.addEventListener('resize', dismiss)
}
onBeforeUnmount(unlisten)
</script>

<template>
  <button ref="trigger" class="more" :aria-label="'更多操作 · ' + label" :popovertarget="id" :disabled="disabled">
    <Ellipsis :size="20" />
  </button>
  <div :id="id" ref="menu" popover="auto" class="menu" @toggle="place" @click="dismiss">
    <slot />
  </div>
</template>

<style scoped>
.more { display: grid; place-items: center; width: 36px; height: 38px; border-radius: 9px; color: var(--secondary); }
.more:hover, .more:has(+ :popover-open) { background: var(--pale); color: var(--accent); }
.menu { position: fixed; inset: auto; margin: 0; width: 178px; border: 1px solid var(--line); padding: 6px; border-radius: 13px; background: white; color: var(--ink); box-shadow: 0 10px 36px #132e5a1c, 0 2px 5px #132e5a0a; }
.menu :slotted(button) { display: flex; align-items: center; gap: 11px; width: 100%; padding: 9px 12px; font-size: 14px; border-radius: 7px; }
.menu :slotted(button:hover) { background: var(--paper); }
.menu :slotted(.danger) { color: #b42f29; }
.menu :slotted(.danger:hover) { background: #fff4f3; }
.menu :slotted(hr) { border: none; border-top: 1px solid var(--hairline); margin: 5px 7px; }
</style>
