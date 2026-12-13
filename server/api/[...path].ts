export default defineEventHandler(event => {
  return proxyRequest(event, useRuntimeConfig(event).apiBase + event.path)
})
