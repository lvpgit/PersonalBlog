export default defineNuxtPlugin(async app => {
  const route = useRoute()
  const { refreshPosts } = useNotebook()
  const { refreshPortfolio } = usePortfolio()
  if (import.meta.server || !app.payload.serverRendered) {
    await Promise.all([refreshPosts(), refreshPortfolio()])
  }

  const updates = import.meta.client ? new BroadcastChannel('personal-blog:updates') : null
  if (updates) {
    updates.onmessage = ({ data }) => {
      if (data === 'portfolio') refreshPortfolio()
      if (data === 'articles') {
        refreshPosts()
        if (route.path.startsWith('/articles/')) refreshNuxtData('article:' + route.params.id)
      }
    }
  }
  return { provide: { notify: (section: 'articles' | 'portfolio') => updates?.postMessage(section) } }
})
