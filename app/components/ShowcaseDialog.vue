<script setup lang="ts">
import { X } from '@lucide/vue'

defineProps<{ title: string, busy?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" :aria-label="title" @cancel="busy && $event.preventDefault()" @close="emit('close')">
    <div class="bar">
      {{ title }}
      <button type="button" class="icon-button" aria-label="关闭" :disabled="busy" @click="dialog?.close()"><X :size="20" /></button>
    </div>
    <slot />
  </dialog>
</template>

<style scoped>
dialog { border: 1px solid var(--line); border-radius: 16px; width: min(640px, 100% - 30px); max-height: 86dvh; max-width: none; background: var(--panel, #fafcff); color: var(--ink); padding: 0 30px 24px; scroll-padding-top: 78px; box-shadow: 0 24px 90px #19366730; }
dialog::backdrop { background: #23395440; backdrop-filter: blur(7px); }
dialog .bar { position: sticky; top: 0; z-index: 1; background: inherit; display: flex; overflow-wrap: anywhere; font-size: 17px; font-weight: 550; gap: 14px; align-items: center; border-bottom: 1px solid var(--line); padding: 24px 0 14px; margin-bottom: 17px; }
dialog.desk-dialog .bar { font-size: 18px; font-weight: 600; padding-block: 16px 12px; }
dialog .bar button { flex-shrink: 0; margin-left: auto; width: 32px; height: 32px; justify-content: center; }
@media (max-width: 700px) {
  dialog { padding: 0 19px 19px; scroll-padding-top: 64px; border-radius: 13px; }
  dialog.desk-dialog .bar { font-size: 17px; padding-block: 12px; }
  dialog .bar { font-size: 15px; margin-bottom: 13px; padding: 14px 0 10px; }
}
@media print { dialog .bar { display: none; } }
</style>
