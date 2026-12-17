<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'

definePageMeta({ layout: 'studio' })
useHead({ title: '登录写作台' })
const error = ref('')
const route = useRoute()
const { site } = usePortfolio()
const { checkSession, send } = useStudio()
const { $notify } = useNuxtApp()
const username = ref('')
const password = ref('')
const pending = ref(false)

async function enter() {
  pending.value = true
  error.value = ''
  try {
    await checkSession()
    await send('login', new URLSearchParams({ username: username.value, password: password.value }), 'POST')
    $notify('login')
    await navigateTo(studioDestination(route.query.next), { replace: true })
  } catch (e) {
    error.value = (e as { status?: number }).status === 401 ? '账号或密码不正确。' : '登录失败，请检查服务连接。'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="login inner">
    <div class="welcome">
      <span class="eyebrow">{{ site.name }} · 作者入口</span>
      <h1 class="heading">登录写作台</h1>
      <p v-if="route.query.changed" role="status">密码已修改，请使用新密码登录。</p>
      <form @submit.prevent="enter">
        <label class="field">账号
          <input v-model.trim="username" name="username" autocomplete="username" required placeholder="作者账号">
        </label>
        <label class="field">密码
          <input v-model="password" name="password" type="password" autocomplete="current-password" required placeholder="登录密码">
        </label>
        <p v-if="error" class="error-text" role="alert">{{ error }}</p>
        <button class="primary" :disabled="pending">{{ pending ? '正在登录…' : '登录' }} <ArrowRight :size="18" /></button>
      </form>
    </div>
    <div class="art"><RibbonArt class="sculpture" /></div>
  </div>
</template>

<style scoped>
.login { min-height: min(820px, calc(100svh - var(--bar))); display: grid; grid-template-columns: 46% 50%; align-items: center; justify-content: space-between; }
h1 { font-size: clamp(36px, 4.5vw, 60px); margin: 16px 0 20px; }
.eyebrow { font-size: 14px; letter-spacing: .12em; color: var(--accent); }
form { width: min(100%, 380px); display: grid; gap: 18px; margin-top: 30px; text-align: left; }
input { padding: 12px 15px; }
.welcome button { margin-top: 6px; gap: 14px; padding: 13px 24px; font-size: 16px; }
.art { position: relative; aspect-ratio: 1; }
.sculpture { position: absolute; inset: 2%; }
@media (max-width: 700px) {
  .login { display: flex; min-height: auto; flex-direction: column-reverse; gap: 25px; }
  .art { width: min(58%, 235px); }
  .welcome { width: 100%; max-width: 380px; text-align: center; }
}
</style>
