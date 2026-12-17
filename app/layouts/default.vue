<script setup lang="ts">
import { ArrowUpRight, ChevronDown, Menu, Search, SquarePen, X } from '@lucide/vue'
import { navigation } from '~/data/site'

const props = defineProps<{ previewPath?: string }>()
const { site, profile, isSample } = usePortfolio()
const about = computed(() => profile.value ? '关于我' : '关于本站')
const { session, refreshSession } = useStudio()
const showStudio = computed(() => !props.previewPath && session.value?.authenticated)
// 只传递是否带有会话 Cookie，登录状态由服务端确认。
const hasSessionCookie = useState('has-session-cookie', () =>
  import.meta.server && !!useCookie('PERSONAL_BLOG_SESSION', { readonly: true }).value,
)
const route = useRoute()
const ready = ref(false)
const path = computed(() => props.previewPath ?? route.path)
const isHome = computed(() => path.value === '/')
const links = computed(() => navigation.map(link => ({
  ...link,
  label: link.to === '/about' ? about.value : link.label,
  current: path.value === link.to || path.value.startsWith(link.to + '/'),
})))
const shortcut = ref('Ctrl K')
const searchBox = ref<{ open: () => void }>()
const menuOpen = ref(false)
const menuButton = ref<HTMLButtonElement>()

function openSearch() {
  if (document.querySelector('dialog[open], [aria-haspopup="dialog"][aria-expanded="true"]')) return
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

function recheckAuthor() {
  if (document.visibilityState === 'visible' && showStudio.value) refreshSession()
}

function closeExpandedMenu() {
  if (menuOpen.value && !menuButton.value?.offsetWidth) menuOpen.value = false
}

function closeOutside(event: Event) {
  if (menuOpen.value && !(event.target as Element).closest('.menu-toggle, #main-nav')) menuOpen.value = false
}

watch(() => props.previewPath ?? route.fullPath, () => { menuOpen.value = false })
onMounted(() => {
  if (/Mac|iPhone|iPad/.test(navigator.platform)) shortcut.value = '⌘ K'
  ready.value = true
  if (hasSessionCookie.value && !session.value && !props.previewPath) refreshSession()
  document.addEventListener('visibilitychange', recheckAuthor)
  window.addEventListener('keydown', keydown)
  window.addEventListener('resize', closeExpandedMenu)
  document.addEventListener('pointerdown', closeOutside)
  document.addEventListener('focusin', closeOutside)
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', recheckAuthor)
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('resize', closeExpandedMenu)
  document.removeEventListener('pointerdown', closeOutside)
  document.removeEventListener('focusin', closeOutside)
})
</script>

<template>
  <div class="public-site" :class="{ 'is-home': isHome }">
    <a href="#content" class="skip-link">跳到主要内容</a>
    <header class="topbar shell">
      <SiteMark />
      <span v-if="isHome" class="site-headline">{{ site.headline }}</span>
      <div class="navigation">
        <NuxtLink v-if="isHome" class="quick-about" to="/about" @click="menuOpen = false">{{ about }}</NuxtLink>
        <button ref="menuButton" class="menu-toggle" :disabled="!ready" aria-controls="main-nav" :aria-expanded="menuOpen"
          :aria-label="menuOpen ? '关闭导航' : '打开导航'" @click="menuOpen = !menuOpen">
          <component :is="menuOpen ? X : Menu" v-if="isHome" :size="20" />
          <template v-else>{{ links.find(link => link.current)?.label || '导航' }} <ChevronDown :size="16" /></template>
        </button>
        <nav id="main-nav" :class="{ expanded: menuOpen }" aria-label="主导航">
          <NuxtLink v-for="link in links" :key="link.to" :to="link.to"
            :aria-current="link.current ? 'page' : undefined" @click="menuOpen = false">
            {{ link.label }}
          </NuxtLink>
          <NuxtLink v-if="showStudio" class="mobile-studio" to="/admin">写作台 <ArrowUpRight :size="16" /></NuxtLink>
        </nav>
        <button class="search-button" :disabled="!ready || !!previewPath" aria-label="搜索文章和项目" aria-keyshortcuts="Control+k Meta+k"
          :title="'搜索 (' + shortcut + ')'" @click="openSearch">
          <Search :size="18" :stroke-width="1.7" /><span>搜索</span><kbd>{{ shortcut }}</kbd>
        </button>
      </div>
    </header>
    <main id="content">
      <slot />
    </main>
    <footer class="bottom shell">
      <span>© {{ new Date().getFullYear() }} {{ site.name }}<span v-if="isHome && isSample" class="sample">示例资料</span></span>
      <div class="footer-links">
        <RssLink v-if="!previewPath" />
        <NuxtLink v-if="showStudio" to="/admin"><SquarePen :size="15" /> 写作台</NuxtLink>
        <NuxtLink v-else-if="isHome" to="/about">{{ about }} <ArrowUpRight :size="14" /></NuxtLink>
      </div>
    </footer>
    <SiteSearch v-if="!previewPath" ref="searchBox" />
  </div>
</template>

<style scoped>
.public-site { min-height: 100svh; display: flex; flex-direction: column; }
.is-home {
  --site-width: 1080px; --gutter: 6vw; --ink: #192e4a; --muted: #596b84; --line: #dce4f0;
  background: linear-gradient(163deg, #f5f8ff, #fbfcff 56%, #f9fbfe);
}
.is-home .topbar { height: 102px; border-bottom: 1px solid var(--line); }
.is-home .topbar .site-mark { font: 750 25px/1.35 var(--serif); letter-spacing: .03em; }
.site-headline {
  font-size: 13px; letter-spacing: .05em; color: var(--muted); max-width: 20vw; line-height: 1.4;
  margin-left: 20px; padding-left: 20px; border-left: 1px solid #ccdaeb;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.is-home nav a { font-size: 14px; }
.is-home .bottom { font-size: 12px; padding-block: 15px 18px; }
.topbar { height: 96px; position: relative; z-index: 4; display: flex; align-items: center; }
.topbar .site-mark { font-size: 22px; font-weight: 640; letter-spacing: .015em; }
.navigation {
  container-type: inline-size; position: relative; display: flex; align-items: center; justify-content: flex-end;
  flex: 1; min-width: 136px; height: 100%; color: var(--secondary);
}
nav, .search-button { display: flex; align-items: center; }
nav { gap: 34px; margin-left: 14px; }
nav a { position: relative; padding: 10px 0; font-size: 15px; }
nav a[aria-current] { color: var(--accent); }
nav a::after {
  content: ''; position: absolute; inset: auto 0 2px; height: 2px; border-radius: 2px;
  background: var(--accent); transform: scaleX(0); transition: transform .2s var(--ease);
}
nav a[aria-current]::after, nav a:hover::after { transform: scaleX(1); }
.search-button {
  gap: 8px; min-height: 38px; margin-left: 32px; padding: 0 8px 0 12px; font-size: 14px;
  border: 1px solid var(--line); border-radius: 9px; background: var(--glass);
}
.search-button:enabled:hover { background: white; border-color: #b7caee; }
kbd { margin-left: 12px; padding: 1px 6px; font: 12px/1.6 var(--mono); color: var(--muted); background: #edf2fa; border-radius: 4px; }
.menu-toggle, .mobile-studio, .quick-about { display: none; }
main { flex: 1; }
.bottom {
  display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 19px 0 28px;
  border-top: 1px solid var(--line); color: var(--muted); font-size: 13px; overflow-wrap: anywhere;
}
.sample { margin-left: 14px; padding-left: 14px; border-left: 1px solid var(--line); white-space: nowrap; }
.footer-links { display: flex; align-items: center; gap: 22px; flex-shrink: 0; }
.footer-links > :deep(a) { display: inline-flex; gap: 7px; align-items: center; min-height: 36px; }
@media (max-width: 1010px) {
  .site-headline { display: none; }
  .is-home { --gutter: 5vw; }
  .is-home .topbar { height: 86px; }
}
@media (max-width: 760px) {
  .is-home { --gutter: 22px; }
  .is-home .topbar { height: 72px; }
  .is-home .topbar .site-mark { font-size: 22px; gap: 6px; }
  .is-home .navigation { max-width: 355px; margin-left: auto; }
}
@media (max-width: 850px) {
  .topbar { height: 82px; }
  .topbar .site-mark { font-size: 20px; }
}
@media (max-width: 620px) {
  .topbar { height: 68px; }
  .topbar .site-mark { font-size: 19px; gap: 7px; }
  .topbar :deep(.site-mark span) { max-width: 52vw; }
  .bottom { padding: 13px 0 18px; font-size: 12px; gap: 10px; }
  .footer-links { gap: 14px; }
  .sample { display: inline-block; margin-left: 8px; padding-left: 8px; }
}
@media (max-width: 365px) {
  .is-home { --gutter: 16px; }
}
@container (max-width: 458px) {
  nav { gap: 24px; }
  .search-button { width: 44px; height: 44px; margin-inline: 14px -10px; padding: 0; justify-content: center; background: none; border: 0; }
  .is-home .search-button { margin-right: 0; }
  .search-button svg { width: 20px; height: 20px; }
  .search-button span, kbd { display: none; }
}
@container (max-width: 355px) {
  .menu-toggle { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 44px; font-size: 14px; }
  .menu-toggle[aria-expanded=true] svg { transform: rotate(180deg); }
  .is-home .menu-toggle { order: 1; width: 40px; justify-content: flex-end; }
  .is-home .search-button { margin: 0 0 0 6px; }
  .quick-about { display: inline-flex; align-items: center; min-height: 44px; font-size: 14px; white-space: nowrap; }
  .search-button { margin-left: 12px; }
  nav {
    display: none; position: absolute; inset: calc(100% - 5px) 0 auto auto; width: min(232px, 82vw);
    background: var(--paper); border: 1px solid var(--line); padding: 7px;
    border-radius: 14px; box-shadow: 0 12px 36px #0f254617; max-height: calc(100dvh - 96px); overflow-y: auto;
  }
  nav.expanded { display: grid; gap: 0; }
  nav a { padding: 11px 15px; border-radius: 8px; }
  nav a::after { display: none; }
  nav a[aria-current], nav a:hover { background: var(--pale); }
  .mobile-studio { display: flex; align-items: center; gap: 6px; }
}
</style>
