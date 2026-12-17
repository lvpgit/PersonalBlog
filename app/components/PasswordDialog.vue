<script setup lang="ts">
import { KeyRound, X } from '@lucide/vue'

defineProps<{ username: string }>()
const emit = defineEmits<{ close: [] }>()
const { send, finishSession } = useStudio()
const dialog = ref<HTMLDialogElement>()
const currentPassword = ref('')
const newPassword = ref('')
const confirmation = ref('')
const error = ref('')
const pending = ref(false)

async function change() {
  if (newPassword.value !== confirmation.value) {
    error.value = '两次输入的新密码不一致。'
    return
  }
  pending.value = true
  try {
    await send('admin/account/password', { currentPassword: currentPassword.value, newPassword: newPassword.value })
    await finishSession(true)
  } catch (e) {
    error.value = saveMessage(e)
    pending.value = false
  }
}

onMounted(() => dialog.value!.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" aria-labelledby="password-title" @cancel.prevent="!pending && emit('close')">
    <header>
      <h2 id="password-title">修改密码</h2>
      <button type="button" aria-label="关闭" class="icon-button" :disabled="pending" @click="emit('close')"><X :size="19" /></button>
    </header>
    <p>保存后，所有设备都需要使用新密码重新登录。</p>
    <form @submit.prevent="change" @input="error = ''">
      <input type="text" autocomplete="username" :value="username" hidden readonly>
      <label class="field">当前密码
        <input v-model="currentPassword" type="password" autocomplete="current-password" required autofocus>
      </label>
      <label class="field">新密码
        <input v-model="newPassword" type="password" aria-label="新密码" aria-describedby="length-hint" autocomplete="new-password" required minlength="12" maxlength="72">
        <small id="length-hint">至少 12 个字符，最多 72 个 UTF-8 字节。</small>
      </label>
      <label class="field">确认新密码
        <input v-model="confirmation" type="password" autocomplete="new-password" required maxlength="72">
      </label>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <div class="actions">
        <button type="button" class="secondary" :disabled="pending" @click="emit('close')">取消</button>
        <button type="submit" class="primary" :disabled="pending"><KeyRound :size="16" />{{ pending ? '保存中…' : '修改并退出' }}</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
dialog { width: min(458px, 100% - 28px); max-width: none; padding: clamp(20px, 4vw, 32px); border: 1px solid var(--hairline); border-radius: 18px; color: var(--ink); box-shadow: 0 24px 80px #12345b24; }
dialog::backdrop { background: #152f5840; backdrop-filter: blur(5px); }
header, .actions { display: flex; align-items: center; justify-content: space-between; }
h2 { font: 650 26px/1.4 var(--serif); }
.icon-button { margin: -8px -10px -8px 0; }
header + p, small { color: var(--muted); }
p { font-size: 14px; margin-top: 8px; }
form { display: grid; gap: 16px; margin-top: 24px; }
.error-text { margin-top: 0; }
.actions { justify-content: end; gap: 10px; margin-top: 8px; }
</style>
