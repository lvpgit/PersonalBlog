import type { FetchError } from 'ofetch'
import type { ImageUpload } from '~/utils/imageLibrary'
import { clearLocalDrafts } from '~/utils/localDrafts'

interface Session {
  authenticated: boolean
  csrfToken: string
}

export function useStudio() {
  const app = useNuxtApp()
  const imageNotice = useState('image-notice', () => '')
  const managed = useState<Project[]>('author-projects', () => [])
  const session = useState<Session | null>('author-session')

  async function checkSession() {
    const previous = session.value
    // 密码变更后，旧会话的第一次请求会被服务端注销。
    const current = await $fetch<Session>('/api/session', { retry: 1, retryStatusCodes: [401] })
    // 等待期间可能已收到另一个标签页的退出消息。
    if (session.value === previous) session.value = current
    return !!session.value?.authenticated
  }

  function refreshSession() {
    return checkSession().catch((error: FetchError) => {
      if (error.status === 401 || error.status === 403) session.value = null
    })
  }

  async function send<T>(path: string, body?: object, method: 'POST' | 'PUT' | 'DELETE' = 'PUT') {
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
  async function uploadFile(file: File, category: 'images' | 'resumes' = 'images') {
    if (file.size > 5 * 1024 * 1024) throw createError({ statusCode: 413 })
    const data = new FormData()
    data.append('file', file)
    return send<ImageUpload>('admin/' + category, data, 'POST')
  }

  async function finishSession(passwordChanged = false) {
    await navigateTo(passwordChanged ? '/admin/login?changed=1' : '/admin/login', { replace: true })
    session.value = null
    app.$notify('logout')
    await clearLocalDrafts().catch(() => {})
  }

  async function signOut() {
    try {
      await send('logout', undefined, 'POST')
      await finishSession()
      return ''
    } catch {
      return '退出未成功，请刷新后重试。'
    }
  }

  return { session, checkSession, refreshSession, send, finishSession, signOut, managed, uploadFile, imageNotice }
}

export function saveMessage(error: unknown) {
  const response = error as FetchError<{ detail?: string }>
  if (response.status === 401 || response.status === 403) return '登录已失效。请保留当前输入，在新标签页重新登录后再保存。'
  if (response.status === 409) return response.data?.detail || '内容已被更新，请保留修改并刷新页面。'
  if (response.statusCode === 413) return '文件不能超过 5 MB。'
  if (response.status === 400) {
    const reason = response.data?.detail
    return reason && reason !== 'Invalid request content.' ? reason : '请检查字段长度、标签数量和链接格式。'
  }
  return '保存未成功，请检查服务连接后重试。'
}
