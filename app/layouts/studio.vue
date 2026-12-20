<script setup lang="ts">
import { ArrowUpRight, BookMarked, BookOpenText, ChartNoAxesCombined, FolderKanban, Images, LogOut, Settings2, UserRound } from '@lucide/vue'

const route = useRoute()
const { send, finishSession, session } = useStudio()
const error = ref('')
const sections = [
  { path: '/admin', label: '文章管理', icon: BookOpenText },
  { path: '/admin/series', label: '专栏管理', icon: BookMarked },
  { path: '/admin/projects', label: '项目管理', icon: FolderKanban },
  { path: '/admin/images', label: '图片库', icon: Images },
  { path: '/admin/stats', label: '数据概览', icon: ChartNoAxesCombined },
  { path: '/admin/profile', label: '个人资料', icon: UserRound },
  { path: '/admin/settings', label: '设置', icon: Settings2 },
]
const active = computed(() => route.path.startsWith('/admin/write/') ? '/admin' : route.path)
const login = computed(() => route.path === '/admin/login')
const locked = computed(() => !login.value && !session.value?.authenticated)

async function signOut() {
  try {
    await send('logout', undefined, 'POST')
    await finishSession()
  } catch {
    error.value = '退出未成功，请刷新后重试。'
  }
}
</script>

<template>
  <div class="studio">
    <header v-if="!locked" class="shell" :class="{ login }">
      <SiteMark />
      <span class="studio-name">写作台</span>
      <nav v-if="!login" aria-label="写作台导航">
        <NuxtLink v-for="section in sections" :key="section.path" :to="section.path"
          :aria-label="section.label" :aria-current="active === section.path ? 'page' : undefined">
          <component :is="section.icon" :size="17" />
          <span>{{ section.label }}</span>
          <span class="short">{{ section.label.slice(0, 2) }}</span>
        </NuxtLink>
      </nav>
      <NuxtLink to="/" class="home-link">查看博客 <ArrowUpRight :size="16" /></NuxtLink>
      <button v-if="!login" aria-label="退出登录" title="退出登录" @click="signOut">
        <LogOut :size="17" /><span>退出</span>
      </button>
    </header>
    <p v-if="error" role="alert" class="shell error-text">{{ error }}</p>
    <main>
      <section v-if="locked" class="inner locked" role="status">
        <h1 class="heading">请重新登录</h1>
        <p>请保留此页，登录后可继续编辑。</p>
        <a class="primary" href="/admin/login" target="_blank" rel="noopener">在新标签页登录 <ArrowUpRight :size="16" /></a>
      </section>
      <slot />
    </main>
  </div>
</template>

<style scoped>
.studio { min-height: 100svh; background: radial-gradient(ellipse at 76% 0%, #e8f1ff, transparent 51%), linear-gradient(130deg, #f4f8ff, #f8fafe 60%, #f2f6ff); }
.locked { text-align: center; padding-top: 22vh; }
.locked p { margin: 12px 0 24px; color: var(--secondary); }
header { display: flex; align-items: center; min-height: var(--bar); border-bottom: 1px solid var(--line); }
.studio-name { flex-shrink: 0; font-size: 16px; line-height: 1.15; border-left: 1px solid #9ab0ce; margin-left: 19px; padding-left: 19px; color: var(--secondary); }
.home-link, button, nav a { display: inline-flex; align-items: center; gap: 6px; min-height: 42px; font-size: 14px; color: var(--secondary); }
.home-link { margin-left: auto; }
.home-link, button, nav { flex-shrink: 0; }
header :deep(.site-mark span) { max-width: min(25vw, 8.5em); }
button { margin-left: 26px; }
button:hover, .home-link:hover, nav a:hover, nav a[aria-current=page] { color: var(--accent); }
.error-text { padding-block: 10px; }
nav { align-self: stretch; display: flex; gap: clamp(16px, 2.25vw, 38px); margin-left: auto; }
nav a { position: relative; gap: 8px; font-size: 15px; }
.short { display: none; }
nav a[aria-current=page] { font-weight: 600; }
nav a[aria-current=page]::after { position: absolute; content: ''; height: 2px; inset: auto 0 -1px; background: var(--accent); }
@media (max-width: 1350px) {
  header:not(.login) { flex-wrap: wrap; padding-top: 12px; }
  nav { width: 100%; order: 1; justify-content: center; gap: clamp(14px, 3vw, 42px); margin-top: 6px; }
  nav a { min-height: 50px; }
}
@media (max-width: 820px) {
  nav { display: grid; grid-template-columns: repeat(7, 1fr); gap: 0; }
  nav a { flex-direction: column; justify-content: center; gap: 4px; min-height: 56px; font-size: 13px; }
}
@media (max-width: 620px) {
  .studio-name { font-size: 14px; margin-left: 12px; padding-left: 12px; }
  button { margin-left: 5px; min-width: 42px; justify-content: center; }
  button span { display: none; }
  .home-link { font-size: 13px; }
  nav a span { display: none; }
  nav a .short { display: inline; }
}
@media (max-width: 465px) {
  header :deep(.site-mark span) { max-width: 24vw; }
}
@media (max-width: 354px) {
  header:not(.login) .studio-name { display: none; }
  header:not(.login) :deep(.site-mark span) { max-width: 34vw; }
}
</style>

<style>
.studio .desk { width: min(1140px, 100% - 2 * var(--gutter)); margin: auto; padding-bottom: 80px; }
.studio .sheets { background: #ffffffd9; border-radius: 17px; border: 1px solid #dbe5f5; box-shadow: 0 12px 46px #234f9807; }
.studio .row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; }
.studio .row-action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 38px; border-radius: 8px; padding-inline: 9px; color: var(--secondary); font-size: 14px; white-space: nowrap; }
.studio .row-action:hover { background: var(--pale); color: var(--accent); }
.studio .row-action.emphasis { color: var(--accent); }
@media (max-width: 700px) {
  .studio .desk { width: calc(100% - 28px); }
  .studio .row-actions { gap: 3px; }
  .studio .row-action { padding-inline: 6px; font-size: 13px; }
  .studio .sheets { border-radius: 13px; }
}
</style>
