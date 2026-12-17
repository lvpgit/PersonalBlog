export default defineNuxtPlugin(async app => {
  const route = useRoute()
  const { refreshPortfolio } = usePortfolio()
  if (import.meta.server || !app.payload.serverRendered) await refreshPortfolio()

  const updates = import.meta.client ? new BroadcastChannel('personal-blog:updates') : null
  if (updates) {
    const { session, refreshSession } = useStudio()
    updates.onmessage = async ({ data }) => {
      const editing = route.path.startsWith('/admin') && route.path !== '/admin/login'
      if (data === 'logout') {
        session.value = null
        return
      }
      if (data === 'login') {
        if (!editing) await refreshSession()
        return
      }
      if (data === 'portfolio' || (data === 'articles' && route.path === '/admin/projects')) await refreshPortfolio(editing)
      if (editing) await refreshNuxtData('studio-articles')
      else if (data !== 'draft') await refreshNuxtData()
    }
  }
  function notify(section: 'articles' | 'portfolio' | 'draft' | 'login' | 'logout') {
    if (section === 'articles' || section === 'portfolio') clearNuxtData(key => key.startsWith('public:'))
    updates?.postMessage(section)
  }
  return { provide: { notify } }
})
