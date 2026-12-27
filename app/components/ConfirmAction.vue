<script setup lang="ts">
defineProps<{ action: string, name: string, busy: boolean, danger?: boolean }>()
const emit = defineEmits<{ confirm: [], cancel: [] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value!.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" aria-labelledby="confirm-title" aria-describedby="confirm-text" @cancel.prevent="!busy && emit('cancel')">
    <h2 id="confirm-title">{{ action }}？</h2>
    <p class="name">「{{ name }}」</p>
    <p id="confirm-text"><slot /></p>
    <div>
      <button class="secondary" :disabled="busy" autofocus @click="emit('cancel')">取消</button>
      <button class="primary" :class="{ danger }" :disabled="busy" @click="emit('confirm')">{{ busy ? '处理中…' : action }}</button>
    </div>
  </dialog>
</template>

<style scoped>
dialog { max-width: none; width: min(420px, 100% - 32px); border: 1px solid var(--hairline); border-radius: 18px; background: var(--panel, white); color: var(--ink); padding: 27px; box-shadow: 0 24px 80px #12345b24; }
dialog::backdrop { background: #152f5840; backdrop-filter: blur(5px); }
h2 { font: 650 25px/1.4 var(--serif); }
.studio dialog h2 { font: 600 18px/1.4 var(--sans); }
.name { color: var(--ink); font-size: 16px; margin: 15px 0 6px -7px; }
p { color: var(--secondary); font-size: 14px; }
div { display: flex; justify-content: flex-end; gap: 12px; margin-top: 26px; }
.danger { background: #bc3329; }
.danger.primary:not(:disabled):hover { background: #9f271e; }
</style>
