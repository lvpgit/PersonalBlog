export default defineEventHandler(event => {
  // 与后端的 multipart 请求上限对齐，单文件大小由 Spring 单独检查。
  const length = Number(getRequestHeader(event, 'content-length'))
  if (length > 6 * 1024 * 1024) {
    throw createError({ statusCode: 413, statusMessage: 'Payload Too Large' })
  }
  // 公开文章和作品集始终以访客身份读取，避免改密后的旧会话影响页面加载。
  const isPublic = /^\/api\/(articles|feed|projects|portfolio|series)(\/|$)/.test(getRequestURL(event).pathname)
  return proxyRequest(event, useRuntimeConfig(event).apiBase + event.path, {
    streamRequest: length > 0 || !!getRequestHeader(event, 'transfer-encoding'),
    // Cookie 由代理显式转发。关闭 Fetch 自带的凭据处理，避免 401 触发流式请求重放。
    fetchOptions: { credentials: 'omit' },
    headers: isPublic ? { cookie: '' } : undefined,
  })
})
