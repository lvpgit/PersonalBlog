import type { FetchError } from 'ofetch'

interface Session {
  authenticated: boolean
  csrfToken: string
}

export function useStudio() {
  const session = useState<Session | null>('author-session')

  async function checkSession() {
    session.value = await $fetch<Session>('/api/session')
    return session.value.authenticated
  }

  async function send<T>(path: string, body?: object, method: 'POST' | 'PUT' = 'PUT') {
    if (!session.value) await checkSession()
    return $fetch<T>('/api/' + path, {
      method, body,
      headers: { 'X-CSRF-TOKEN': session.value!.csrfToken },
      onResponseError({ response }) {
        if (response.status === 401 || response.status === 403) session.value = null
      },
      retry: 0,
    })
  }
  return { checkSession, send }
}

export function saveMessage(error: unknown) {
  const response = error as FetchError<{ detail?: string }>
  if (response.status === 401 || response.status === 403) return '登录已失效。请保留当前输入，在新标签页重新登录后再保存。'
  if (response.status === 409) return response.data?.detail || '内容已被更新，请保留修改并刷新页面。'
  if (response.status === 413) return '图片不能超过 5 MB。'
  if (response.status === 400) {
    const reason = response.data?.detail
    return reason && reason !== 'Invalid request content.' ? reason : '请检查字段长度、标签数量和链接格式。'
  }
  return '保存未成功，请检查服务连接后重试。'
}
