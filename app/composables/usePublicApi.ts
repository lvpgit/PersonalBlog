// SSR 直接读取公开接口，浏览器走同源代理。管理请求仍经过带会话的 /api。
export function usePublicApi(path: string) {
  const base = import.meta.server ? useRuntimeConfig().apiBase : ''
  return base + '/api/' + path
}
