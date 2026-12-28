<script setup lang="ts">
import {
  ArrowUpRight, BookMarked, BookOpenText, ChartNoAxesCombined, FolderKanban, Globe, Images, Link2,
  LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings2, SquarePen, UserRound, X,
} from '@lucide/vue'

const route = useRoute()
const { session, signOut, imageNotice } = useStudio()
const { profile, identity } = usePortfolio()
const sections = [
  { path: '/admin', label: '文章管理', icon: BookOpenText, group: '内容管理' },
  { path: '/admin/series', label: '专栏管理', icon: BookMarked },
  { path: '/admin/projects', label: '项目管理', icon: FolderKanban },
  { path: '/admin/images', label: '图片库', icon: Images },
  { path: '/admin/links', label: '站内链接', icon: Link2 },
  { path: '/admin/stats', label: '数据概览', icon: ChartNoAxesCombined, group: '站点' },
  { path: '/admin/profile', label: '个人资料', icon: UserRound },
  { path: '/admin/settings', label: '设置', icon: Settings2 },
]
const login = computed(() => route.path === '/admin/login')
const locked = computed(() => !login.value && !session.value?.authenticated)
const navigation = computed(() => !login.value && !locked.value && !route.path.startsWith('/admin/write/'))
const small = window.matchMedia('(max-width: 1000px)')
const mobile = ref(small.matches)
const collapsed = useState('studio-collapsed', () => false)
const sidebar = ref<HTMLDialogElement>()
const error = ref('')

function resize() {
  mobile.value = small.matches
}
function toggle() {
  if (mobile.value) sidebar.value?.close()
  else collapsed.value = !collapsed.value
}
function shortcut(event: KeyboardEvent) {
  if (!navigation.value || !(event.ctrlKey || event.metaKey) || event.key !== '\\' || document.querySelector('dialog[open]')) return
  event.preventDefault()
  if (mobile.value) sidebar.value?.showModal()
  else toggle()
}
function closeDrawer() {
  if (mobile.value) sidebar.value?.close()
}
watch(() => route.path, closeDrawer)
onMounted(() => {
  small.addEventListener('change', resize)
  window.addEventListener('keydown', shortcut)
})
onUnmounted(() => {
  small.removeEventListener('change', resize)
  window.removeEventListener('keydown', shortcut)
})
</script>

<template>
  <div class="studio" :class="{ workspace: navigation, compact: collapsed && !mobile }">
    <header v-if="login || (navigation && mobile)" class="studio-head" :class="{ login }">
      <button v-if="!login" class="icon" aria-label="打开写作台导航" aria-haspopup="dialog" @click="sidebar?.showModal()">
        <Menu :size="20" />
      </button>
      <SiteMark stamp />
      <span class="studio-name">写作台</span>
      <NuxtLink v-if="!login && route.path === '/admin'" to="/admin/write/new" class="icon" aria-label="写文章">
        <SquarePen :size="19" />
      </NuxtLink>
      <NuxtLink v-else to="/" class="home-link">查看博客 <ArrowUpRight :size="16" /></NuxtLink>
    </header>
    <component :is="mobile ? 'dialog' : 'aside'" v-if="navigation" ref="sidebar" class="sidebar"
      aria-label="写作台菜单" @click.self="closeDrawer">
      <div class="side-content">
        <div class="side-head">
          <SiteMark stamp />
          <button class="icon" :aria-label="mobile ? '关闭导航' : collapsed ? '展开导航' : '收起导航'"
            :title="mobile ? '关闭导航' : '切换导航 (Ctrl / ⌘ + ＼)'" @click="toggle">
            <X v-if="mobile" :size="18" /><PanelLeftOpen v-else-if="collapsed" :size="17" /><PanelLeftClose v-else :size="17" />
          </button>
        </div>
        <nav aria-label="写作台导航">
          <template v-for="section in sections" :key="section.path">
            <small v-if="section.group">{{ section.group }}</small>
            <NuxtLink :to="section.path" class="side-item" :aria-label="section.label" :title="section.label"
              :aria-current="route.path === section.path ? 'page' : undefined" @click="closeDrawer">
              <component :is="section.icon" :size="18" />
              <span>{{ section.path === '/admin/settings' ? '站点设置' : section.label }}</span>
            </NuxtLink>
          </template>
        </nav>
        <NuxtLink to="/" class="side-item visit" title="查看博客" aria-label="查看博客">
          <Globe :size="17" /><span>查看博客</span><ArrowUpRight :size="15" />
        </NuxtLink>
        <div class="account">
          <img v-if="profile?.avatar" :src="thumbnailUrl(profile.avatar)" alt="" width="34" height="34">
          <b v-else aria-hidden="true">{{ Array.from(identity.name)[0] }}</b>
          <div><strong>{{ identity.name }}</strong><small>站点作者</small></div>
          <button class="icon" aria-label="退出登录" title="退出登录" @click="async () => { error = await signOut() }"><LogOut :size="17" /></button>
        </div>
        <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      </div>
    </component>
    <main>
      <section v-if="locked" class="inner locked" role="status">
        <h1 class="heading">请重新登录</h1>
        <p>请保留此页，登录后可继续编辑。</p>
        <a class="primary" href="/admin/login" target="_blank" rel="noopener">在新标签页登录 <ArrowUpRight :size="16" /></a>
      </section>
      <div v-show="!locked"><slot /></div>
      <DeskNotice v-model="imageNotice" />
    </main>
  </div>
</template>

<style scoped>
.studio {
  --gutter: clamp(24px, 3.1vw, 58px); --rail: clamp(192px, 15.85vw, 238px);
  color: var(--ink); font-family: var(--sans); background: white; min-height: 100svh;
}
.workspace { display: grid; grid-template-columns: var(--rail) minmax(0, 1fr); align-items: start; }
.compact { --rail: 72px; }
main { min-width: 0; }
.locked { text-align: center; padding-top: 22vh; }
.locked p { margin: 12px 0 24px; color: var(--secondary); }
.studio-head, .home-link, .side-head, .side-item, .account { display: flex; align-items: center; }
.studio-head { gap: 12px; height: 58px; padding-inline: 8px; border-bottom: 1px solid var(--line); background: white; }
.studio-head.login { height: var(--bar); padding-inline: var(--gutter); }
.studio-head > :last-child { margin-left: auto; }
.home-link { color: var(--secondary); font-size: 13px; gap: 5px; flex: none; }
.studio-name { white-space: nowrap; border-left: 1px solid var(--line); padding-left: 12px; color: var(--secondary); font-size: 13px; line-height: 1.1; }
.site-mark { font: 700 21px/1.2 var(--serif); }
.site-mark :deep(img) { width: 32px; height: 32px; }
.icon { flex: none; display: grid; place-items: center; width: 34px; height: 36px; border-radius: 7px; color: var(--secondary); }
.icon:hover, .side-item:hover { background: #1937480d; color: var(--accent); }
.sidebar { position: sticky; top: 0; height: 100dvh; color: var(--secondary); background: #f4f7f9; border-right: 1px solid var(--line); }
.side-content { min-height: 100%; max-height: 100%; overflow: auto; display: flex; flex-direction: column; padding: 0 14px 16px; }
.side-head { min-height: 80px; padding: 0 5px 0 9px; gap: 6px; justify-content: space-between; }
nav { display: flex; flex-direction: column; padding: 8px 0 36px; gap: 4px; }
nav small { font-size: 12px; line-height: 22px; margin: 12px 0 6px; padding: 0 12px; color: var(--muted); font-weight: 500; }
nav small:not(:first-child) { margin-top: 28px; }
.side-item { padding: 0 13px; min-height: 42px; gap: 12px; border-radius: 8px; white-space: nowrap; font-size: 14px; }
.side-item span { flex: 1; }
.side-item[aria-current=page] { background: var(--pale); color: var(--accent); font-weight: 600; }
.side-item[aria-current=page] svg { stroke-width: 2; }
.visit { margin-top: auto; font-size: 13px; }
.account { border-top: 1px solid var(--line); margin-top: 14px; gap: 11px; padding: 17px 4px 0 9px; }
.account b, .account img { flex: none; border-radius: 50%; width: 34px; height: 34px; object-fit: cover; }
.account b { display: grid; place-items: center; font: 600 16px var(--serif); color: var(--accent); background: #dce9ef; }
.account div { flex: 1; min-width: 0; }
.account strong { display: block; font-size: 13px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.account small { display: block; font-size: 11px; color: var(--muted); }
.compact .side-head { padding: 22px 0 6px; flex-direction: column; gap: 18px; }
.compact .side-head :deep(.site-mark span), .compact .side-item span, .compact nav small:first-child,
.compact .visit svg:last-child, .compact .account > :not(button) { display: none; }
.compact .side-item, .compact .account { padding-inline: 0; justify-content: center; }
.compact nav { gap: 8px; }
.compact nav small { height: 0; margin: 8px 3px; border-top: 1px solid var(--line); overflow: hidden; }
@media (max-width: 1000px) {
  .workspace { display: block; }
  .studio-head:not(.login) { position: sticky; top: 0; z-index: 4; }
  .studio-head .site-mark { font-size: 18px; }
  .studio-head :deep(img) { width: 27px; height: 27px; }
  .studio-head .icon { width: 40px; height: 40px; }
  .sidebar { position: fixed; inset: 0 auto 0 0; margin: 0; padding: 0; max-width: none; width: min(270px, 86vw); max-height: none; border: 0; }
  .sidebar::backdrop { background: #122a3a59; }
  .side-head { min-height: 68px; }
  nav { padding-top: 0; }
  nav small:not(:first-child) { margin-top: 18px; }
}
@media (min-width: 761px) and (max-width: 1000px) {
  .studio-head a[aria-label=写文章] { display: none; }
}
@media (max-width: 700px) {
  .studio { --gutter: clamp(16px, 5vw, 24px); }
  .studio-head { gap: 8px; }
  .login .studio-name { display: none; }
}
</style>

<style>
.studio, .image-dialog {
  --ink: #182b3c; --secondary: #42596a; --muted: #607484; --accent: #10677a; --stamp: #095568;
  --paper: #f5f8fa; --pale: #dfeff2; --line: #dce5eb; --hairline: #e6ecf0; --glass: #fff;
  --sans: "Segoe UI", "Noto Sans SC Variable", var(--system-sans);
  --panel: #fff;
}
.studio :where(button, a) svg { stroke-width: 1.75; }
.studio .desk { width: min(1320px, 100% - 2 * var(--gutter)); margin-inline: auto; padding-bottom: 70px; }
.studio .sheets { background: #fff; border-radius: 12px; border: 1px solid var(--line); }
.studio .row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; }
.studio .row-action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 38px; border-radius: 8px; padding-inline: 9px; color: var(--secondary); font-size: 14px; white-space: nowrap; }
.studio .row-action:hover { background: var(--pale); color: var(--accent); }
.studio .row-action.emphasis { color: var(--accent); }
.studio .field :is(textarea, input, select):focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--pale); }
@media (max-width: 1000px) {
  html:has(.studio.workspace) { scroll-padding-top: 68px; }
}
@media (max-width: 700px) {
  .studio .desk { width: calc(100% - 28px); }
  .studio .row-actions { gap: 3px; }
  .studio .row-action { padding-inline: 6px; font-size: 13px; }
}
</style>
