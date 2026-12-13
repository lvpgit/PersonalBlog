<script setup lang="ts">
import { ArrowUpRight, Menu, Search, SquarePen, X } from '@lucide/vue'
import { navigation, site } from '~/data/site'

const route = useRoute()
const ready = ref(false)
const isHome = computed(() => route.path === '/')
const searchBox = ref<{ open: () => void }>()
const menuOpen = ref(false)
const menuButton = ref<HTMLButtonElement>()
const header = ref<HTMLElement>()

function openSearch() {
  menuOpen.value = false
  searchBox.value?.open()
}

function keydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    openSearch()
  }
  if (event.key === 'Escape' && menuOpen.value) {
    menuOpen.value = false
    menuButton.value?.focus()
  }
}

function closeOutside(event: Event) {
  if (!header.value?.contains(event.target as Node)) menuOpen.value = false
}

watch(() => route.fullPath, () => { menuOpen.value = false })
onMounted(() => {
  ready.value = true
  window.addEventListener('keydown', keydown)
  document.addEventListener('pointerdown', closeOutside)
  document.addEventListener('focusin', closeOutside)
})
onUnmounted(() => {
  window.removeEventListener('keydown', keydown)
  document.removeEventListener('pointerdown', closeOutside)
  document.removeEventListener('focusin', closeOutside)
})
</script>

<template>
  <div class="public-site" :class="{ 'is-home': isHome }">
    <a href="#content" class="skip-link">跳到主要内容</a>
    <header ref="header" class="topbar shell">
      <SiteMark />
      <div class="spacer" />
      <nav id="main-nav" :class="{ expanded: menuOpen }" aria-label="主导航">
        <NuxtLink v-for="link in navigation" :key="link.to" :to="link.to"
          :class="{ current: route.path === link.to || route.path.startsWith(link.to + '/') }"
          @click="menuOpen = false">
          {{ link.label }}
        </NuxtLink>
        <NuxtLink class="mobile-studio" to="/admin">写作台 <ArrowUpRight :size="16" /></NuxtLink>
      </nav>
      <button class="icon-button search-button" :disabled="!ready" aria-label="搜索文章和项目" aria-keyshortcuts="Control+k Meta+k"
        title="搜索 (Ctrl / ⌘ + K)" @click="openSearch">
        <Search :size="23" :stroke-width="1.8" />
      </button>
      <button ref="menuButton" class="icon-button menu-toggle" :disabled="!ready" aria-controls="main-nav" :aria-expanded="menuOpen"
        :aria-label="menuOpen ? '关闭导航' : '打开导航'" @click="menuOpen = !menuOpen">
        <X v-if="menuOpen" :size="23" /><Menu v-else :size="23" />
      </button>
    </header>
    <main id="content">
      <slot />
    </main>
    <footer class="bottom shell">
      <span>© {{ new Date().getFullYear() }} {{ site.name }}</span>
      <NuxtLink to="/admin"><SquarePen :size="15" /> 写作台</NuxtLink>
    </footer>
    <SiteSearch ref="searchBox" />
  </div>
</template>

<style scoped>
.public-site {
  position: relative; min-height: 100svh; isolation: isolate; display: flex; flex-direction: column;
  background: radial-gradient(ellipse at 85% 0, #dfe9fc80, transparent 46vw),
    linear-gradient(145deg, #f1f5fc, #fbfcff 58%, #f6f9ff);
}
.public-site.is-home {
  background:
    radial-gradient(ellipse 46% 55% at 68% 44%, #c5daf985, transparent 99%),
    radial-gradient(ellipse 30% 50% at 14% 59%, #fff9, transparent),
    linear-gradient(112deg,#eef2fa 6%,#f6f8fe 36%,#e4edfc 73%,#ecf1fc);
}
.topbar {
  height: var(--bar); position: relative; z-index: 4; display: flex; align-items: center;
  border-bottom: 1px solid var(--hairline);
}
nav { display: flex; align-items: center; gap: clamp(34px, 3.8vw, 64px); }
nav a { position: relative; padding: 10px 0; font-size: clamp(16px, 1.26vw, 20px); letter-spacing: .08em; font-weight: 500; }
nav a.current { color: var(--accent); }
nav a::after {
  content: ''; position: absolute; inset: auto 0 4px; height: 1.5px; transform: scaleX(0);
  transform-origin: left; background: currentColor; transition: transform .28s var(--ease);
}
nav a:hover::after, nav a.current::after { transform: scaleX(1); }
.search-button { margin-left: clamp(24px, 3vw, 54px); margin-right: -9px; }
.menu-toggle, .mobile-studio { display: none; }
main { flex: 1; }
.bottom {
  display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 16px 0;
  border-top: 1px solid var(--hairline); color: var(--muted); font-size: 13px;
}
.bottom a { display: inline-flex; gap: 7px; align-items: center; min-height: 36px; }
@media (max-width: 700px) {
  .menu-toggle { display: inline-grid; margin-right: -8px; }
  .search-button { margin-right: 0; }
  nav {
    display: none; position: absolute; inset: calc(100% + 6px) 0 auto; border: 1px solid var(--line);
    background: #fbfcff; box-shadow: 0 20px 60px #172e591a; padding: 12px 22px; border-radius: 14px;
  }
  nav.expanded { display: grid; gap: 0; }
  nav a { border-bottom: 1px solid var(--hairline); padding: 12px 0; }
  nav a::after { display: none; }
  .mobile-studio { display: flex; align-items: center; gap: 6px; color: var(--secondary); border-bottom: 0; }
  .bottom { padding: 10px 0; }
}
</style>
