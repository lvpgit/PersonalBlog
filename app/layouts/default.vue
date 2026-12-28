<script setup lang="ts">
import { ArrowUpRight, Menu, Search, SquarePen, X } from '@lucide/vue'
import { navigation } from '~/data/site'
import { themes, themeKey, type Theme } from '~/data/themes'

const props = defineProps<{ previewPath?: string }>()
const { site, profile, isSample, series } = usePortfolio()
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
const links = computed(() => navigation.filter(link => link.to !== '/series' || series.value.length).map(link => ({
  ...link,
  label: link.to === '/about' ? about.value : link.label,
  current: path.value === link.to || path.value.startsWith(link.to + '/'),
})))
const shortcut = ref('Ctrl K')
const searchBox = ref<{ open: () => void }>()
const menuOpen = ref(false)
const menuButton = ref<HTMLButtonElement>()

// 首次渲染就使用读者选定的配色。写作台里的访客预览只在当前预览内切换。
const savedTheme = useCookie<string>('blog-theme', { maxAge: 365 * 86400, sameSite: 'lax' })
const preference = props.previewPath ? ref(savedTheme.value) : savedTheme
const theme = computed<Theme>({
  get: () => themes.find(item => item.id === preference.value) ?? themes[0],
  set: item => { preference.value = item.id },
})
provide(themeKey, theme)
useHead(() => ({
  htmlAttrs: { 'data-theme': theme.value.id },
  meta: [{ name: 'theme-color', content: theme.value.paper }],
}))

function openSearch() {
  if (document.querySelector('dialog[open], :popover-open, [aria-haspopup="dialog"][aria-expanded="true"]')) return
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
  window.addEventListener('keydown', keydown)
  window.addEventListener('resize', closeExpandedMenu)
  document.addEventListener('pointerdown', closeOutside)
  document.addEventListener('focusin', closeOutside)
})
onUnmounted(() => {
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('resize', closeExpandedMenu)
  document.removeEventListener('pointerdown', closeOutside)
  document.removeEventListener('focusin', closeOutside)
})
</script>

<template>
  <div class="public-site">
    <ThemeFilters />
    <a href="#content" class="skip-link">跳到主要内容</a>
    <header class="topbar">
      <div class="shell">
        <div class="site-brand">
          <SiteMark stamp />
          <span v-if="site.headline" class="site-headline">{{ site.headline }}</span>
        </div>
        <button ref="menuButton" class="menu-toggle" :disabled="!ready" aria-controls="main-nav" :aria-expanded="menuOpen"
          :aria-label="menuOpen ? '关闭导航' : '打开导航'" @click="menuOpen = !menuOpen">
          <component :is="menuOpen ? X : Menu" :size="20" />
        </button>
        <nav id="main-nav" :class="{ expanded: menuOpen }" aria-label="主导航">
          <NuxtLink v-for="link in links" :key="link.to" :to="link.to"
            :aria-current="link.current ? 'page' : undefined" @click="menuOpen = false">
            {{ link.label }}
          </NuxtLink>
          <NuxtLink v-if="showStudio" class="mobile-studio" to="/admin">写作台 <ArrowUpRight :size="16" /></NuxtLink>
        </nav>
        <div class="site-tools">
          <NuxtLink class="quick-about" to="/about" :aria-current="path === '/about' ? 'page' : undefined" @click="menuOpen = false">{{ about }}</NuxtLink>
          <button class="search-button" :disabled="!ready || !!previewPath" :aria-label="series.length ? '搜索文章、专栏和项目' : '搜索文章和项目'" aria-keyshortcuts="Control+k Meta+k"
            :title="'搜索 (' + shortcut + ')'" @click="openSearch">
            <Search :size="18" :stroke-width="1.7" />
          </button>
          <ThemePicker />
        </div>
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
main { flex: 1; }
.topbar {
  position: sticky; top: 0; z-index: 4; height: var(--nav-height);
  background: color-mix(in srgb, var(--paper) 95%, transparent); backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--line);
}
.topbar .shell { position: relative; height: 100%; display: flex; align-items: center; }
.site-brand, .site-tools, nav, .search-button { display: flex; align-items: center; }
.site-brand { min-width: 0; }
.site-tools { justify-content: flex-end; }
@media (width > 760px) {
  /* 两侧等宽，站名长度和专栏入口的显隐都不会让主导航偏离窗口中心。 */
  .topbar .shell {
    width: min(93%, 1840px); display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); column-gap: 3vw;
  }
}
.topbar .site-mark { font: 740 25px/1.25 var(--serif); letter-spacing: .045em; gap: 10px; }
.site-headline {
  font: 14px/1.3 var(--serif); letter-spacing: .16em; color: var(--muted); max-width: 21vw;
  margin-left: 13px; padding-left: 14px; border-left: 1px solid var(--line);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
nav { gap: clamp(26px, 2.7vw, 44px); font: 560 15px/1.6 var(--serif); }
nav a { position: relative; padding-block: 10px; white-space: nowrap; }
nav a[aria-current], .quick-about[aria-current] { color: var(--accent); font-weight: 650; }
nav a::after {
  content: ''; position: absolute; inset: auto 0 5px; height: 2px;
  background: var(--accent); transform: scaleX(0); transition: transform .2s var(--ease);
}
nav a:is([aria-current], :hover)::after { transform: scaleX(1); }
.search-button { width: 44px; height: 44px; justify-content: center; margin-right: 12px; color: var(--secondary); position: relative; }
.search-button::after { content: ''; position: absolute; right: -6px; height: 20px; width: 1px; background: var(--line); }
.menu-toggle, .mobile-studio, .quick-about { display: none; }
.bottom {
  display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-block: 18px;
  border-top: 1px solid var(--line); color: var(--muted); font-size: 12.5px; overflow-wrap: anywhere;
}
.sample { margin-left: 18px; padding-left: 18px; border-left: 1px solid var(--line); white-space: nowrap; }
.footer-links { display: flex; align-items: center; gap: 24px; flex-shrink: 0; }
.footer-links > :deep(a) { display: inline-flex; gap: 7px; align-items: center; min-height: 36px; }
@media (max-width: 990px) {
  .site-headline { display: none; }
}
@media (max-width: 760px) {
  .topbar .site-mark { font-size: 23px; gap: 9px; }
  .site-tools { container-type: inline-size; flex: 1; min-width: 147px; max-width: 310px; margin-left: auto; }
  .bottom { padding-block: 15px; font-size: 12px; gap: 10px; }
  .footer-links { gap: 13px; }
  .sample { display: inline-block; margin-left: 8px; padding-left: 8px; }
  .menu-toggle, .quick-about { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; }
  .menu-toggle { order: 1; flex: none; width: 44px; }
  .quick-about { font: 560 14px/1.6 var(--serif); white-space: nowrap; }
  .search-button { margin: 0 0 0 5px; }
  .search-button::after { display: none; }
  nav {
    display: none; position: absolute; inset: calc(100% - 5px) 0 auto auto; width: min(232px, 82vw);
    background: var(--paper); border: 1px solid var(--line); padding: 7px;
    border-radius: 10px; box-shadow: 0 12px 36px #0f254617; max-height: calc(100dvh - var(--nav-height) - 12px); overflow-y: auto;
  }
  nav.expanded { display: grid; gap: 0; }
  nav a { padding: 11px 15px; border-radius: 6px; }
  nav a::after { display: none; }
  nav a[aria-current], nav a:hover { background: var(--pale); }
  .mobile-studio { display: flex; align-items: center; gap: 6px; }
}
@media (max-width: 360px) {
  .site-tools { min-width: 135px; }
  .search-button, .menu-toggle { width: 37px; }
}
</style>
