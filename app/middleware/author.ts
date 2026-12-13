export default defineNuxtRouteMiddleware(async (to) => {
  const { checkSession } = useStudio()
  if (await checkSession()) return
  const next = studioDestination(to.fullPath)
  return navigateTo({ path: '/admin/login', query: next === '/admin' ? {} : { next } }, { replace: true })
})
