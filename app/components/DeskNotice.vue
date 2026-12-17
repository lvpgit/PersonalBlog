<script setup lang="ts">
import { CircleCheck, CircleAlert, X } from '@lucide/vue'

const message = defineModel<string>({ required: true })
defineProps<{ error?: boolean }>()
watch(message, (value, _, onCleanup) => {
  if (!value) return
  const timer = setTimeout(() => { message.value = '' }, 5000)
  onCleanup(() => clearTimeout(timer))
})
</script>

<template>
  <Transition>
    <div v-if="message" class="notice" :class="{ error }" :role="error ? 'alert' : 'status'">
      <CircleAlert v-if="error" :size="18" /><CircleCheck v-else :size="18" />
      <p>{{ message }}</p>
      <button aria-label="关闭提示" @click="message = ''"><X :size="16" /></button>
    </div>
  </Transition>
</template>

<style scoped>
.notice { position: fixed; bottom: 28px; left: 50%; transform: translateX(-50%); z-index: 5; display: flex; align-items: center; gap: 10px; color: #126654; width: max-content; max-width: calc(100% - 32px); padding: 10px 12px 10px 18px; background: white; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 8px 30px #18335e20; font-size: 14px; }
.error { color: #b42f29; }
button { padding: 7px; color: var(--muted); }
.v-enter-active, .v-leave-active { transition: opacity .18s, translate .18s; }
.v-enter-from, .v-leave-to { opacity: 0; translate: 0 10px; }
</style>
