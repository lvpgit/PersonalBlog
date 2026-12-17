export default defineNuxtRouteMiddleware(async (to) => {
  const { checkSession } = useStudio()
  const { refreshPortfolio } = usePortfolio()
  if (await checkSession()) return refreshPortfolio(true)
  const next = studioDestination(to.fullPath)
  return navigateTo({ path: '/admin/login', query: next === '/admin' ? {} : { next } }, { replace: true })
})
