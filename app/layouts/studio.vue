<script setup lang="ts">
import { ArrowUpRight, LogOut } from '@lucide/vue'

const route = useRoute()
const { send } = useStudio()
const error = ref('')
const sections = [
  { path: '/admin', label: '文章管理' },
  { path: '/admin/projects', label: '项目管理' },
  { path: '/admin/profile', label: '个人资料' },
]
const active = computed(() => route.path.startsWith('/admin/write/') ? '/admin' : route.path)

async function signOut() {
  try {
    await send('logout', undefined, 'POST')
    await navigateTo('/admin/login', { replace: true })
  } catch {
    error.value = '退出未成功，请刷新后重试。'
  }
}
</script>

<template>
  <div class="studio">
    <header class="shell">
      <SiteMark />
      <span class="studio-name">写作台</span>
      <span class="spacer" />
      <NuxtLink to="/" class="home-link">查看博客 <ArrowUpRight :size="16" /></NuxtLink>
      <button v-if="route.path !== '/admin/login'" aria-label="退出登录" title="退出登录" @click="signOut">
        <LogOut :size="17" /><span>退出</span>
      </button>
    </header>
    <nav v-if="route.path !== '/admin/login'" class="shell tabs" aria-label="写作台导航">
      <NuxtLink v-for="section in sections" :key="section.path" :to="section.path"
        :aria-current="active === section.path ? 'page' : undefined">{{ section.label }}</NuxtLink>
    </nav>
    <p v-if="error" role="alert" class="shell error-text">{{ error }}</p>
    <main><slot /></main>
  </div>
</template>

<style scoped>
.studio { min-height: 100svh; background: linear-gradient(145deg,#f0f5ff,#f7f9fd 55%,#edf3ff); }
header { display: flex; align-items: center; height: var(--bar); border-bottom: 1px solid var(--line); }
.studio-name { font-size: 16px; line-height: 1; border-left: 1px solid #9ab0ce; margin-left: 20px; padding-left: 20px; color: var(--secondary); }
.home-link, button { display: inline-flex; align-items: center; gap: 5px; min-height: 42px; font-size: 14px; color: var(--secondary); }
button { margin-left: 26px; }
button:hover, .home-link:hover { color: var(--accent); }
.error-text { padding-block: 10px; }
nav { border-bottom: 1px solid var(--line); }
nav a[aria-current=page] { color: var(--accent); }
nav a[aria-current=page]::after { position: absolute; content: ''; height: 2px; inset: auto 0 -1px; background: var(--accent); }
@media (max-width: 550px) {
  .studio-name { font-size: 14px; margin-left: 12px; padding-left: 12px; }
  button { margin-left: 8px; padding: 0 6px; }
  button span { display: none; }
  .home-link { font-size: 13px; }
}
</style>
