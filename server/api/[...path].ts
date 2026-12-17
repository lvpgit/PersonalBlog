export default defineEventHandler(event => {
  // 公开文章和作品集始终以访客身份读取，避免改密后的旧会话影响页面加载。
  const isPublic = /^\/api\/(articles|feed|projects|portfolio)(\/|$)/.test(getRequestURL(event).pathname)
  return proxyRequest(event, useRuntimeConfig(event).apiBase + event.path, {
    headers: isPublic ? { cookie: '' } : undefined,
  })
})
