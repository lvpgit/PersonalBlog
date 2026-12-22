export default defineNuxtPlugin(async app => {
  const router = useRouter()
  const { refreshPortfolio } = usePortfolio()
  if (import.meta.server || !app.payload.serverRendered) await refreshPortfolio()

  const updates = import.meta.client ? new BroadcastChannel('personal-blog:updates') : null
  if (updates) {
    const { session, managed, refreshSession } = useStudio()
    const editing = () => {
      const { path } = router.currentRoute.value
      return path.startsWith('/admin') && path !== '/admin/login'
    }

    watch(() => session.value?.authenticated, (active, previous) => {
      if (!previous || active) return
      managed.value = []
      clearNuxtState('studio-article-filters')
      clearNuxtData(key => key.startsWith('studio-'))
      if (editing()) {
        const next = studioDestination(router.currentRoute.value.fullPath)
        router.replace({ path: '/admin/login', query: { next } })
      }
    })

    async function recheckAuthor() {
      const resuming = editing() && !session.value?.authenticated
      if (await refreshSession() && resuming) await refreshPortfolio(true)
    }

    // 这些页面直接读取全局作品集，站内跳转不会重新执行初始化。
    router.beforeResolve((to, from) => {
      if (from.matched.length && to.path !== from.path && ['/', '/projects', '/series', '/about'].includes(to.path)) {
        return refreshPortfolio()
      }
    })

    // 其他浏览器的修改收不到广播，回到页面时重新核对。
    async function resume() {
      if (document.hidden || router.currentRoute.value.path === '/admin/login') return
      if (editing()) return recheckAuthor()
      if (session.value?.authenticated) refreshSession()
      await Promise.all([refreshPortfolio(), refreshNuxtData()])
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', event => {
      if (event.persisted) resume()
    })

    updates.onmessage = async ({ data }) => {
      if (data === 'logout') {
        session.value = null
        return
      }
      if (data === 'login') return recheckAuthor()
      const author = editing()
      if (author && !session.value?.authenticated) return
      if (data === 'portfolio' || (!author && data !== 'draft') || (data === 'articles' && router.currentRoute.value.path === '/admin/projects')) {
        await refreshPortfolio(author)
      }
      if (author) {
        const keys = ['studio-articles', 'studio-series/counts', 'studio-projects/counts']
        if (data === 'series') keys.push('studio-series')
        if (data === 'articles') keys.push('studio-project-records')
        await refreshNuxtData(keys)
      } else if (data !== 'draft') await refreshNuxtData()
    }
  }
  function notify(section: 'articles' | 'portfolio' | 'series' | 'draft' | 'login' | 'logout') {
    if (section === 'articles' || section === 'series') refreshPortfolio()
    if (section === 'articles' || section === 'portfolio' || section === 'series') clearNuxtData(key => key.startsWith('public:'))
    updates?.postMessage(section)
  }
  return { provide: { notify } }
})
