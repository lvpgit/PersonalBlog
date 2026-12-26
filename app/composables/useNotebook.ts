import type { ArticleSummary, ManagedSeries } from '~/utils/notebook'

// 管理页之间共用数据与刷新通知。进入新页面时重新读取，避免复用之前页面的旧列表。
export async function useStudioList<T>(name: 'series' | 'series/counts' | 'projects/counts', initial: T) {
  const list = useAsyncData('studio-' + name, () => $fetch<T>('/api/admin/' + name), {
    immediate: false, default: () => initial,
  })
  await list.execute()
  return list
}

export function useManagedSeries() {
  return useStudioList<ManagedSeries[]>('series', [])
}

export function useStudioKeyword(input: Ref<string>) {
  const keyword = ref(input.value.trim())
  watch(input, (value, _, onCleanup) => {
    const term = value.trim()
    if (!term) {
      keyword.value = ''
      return
    }
    const timer = setTimeout(() => { keyword.value = term }, 240)
    onCleanup(() => clearTimeout(timer))
  })
  return keyword
}

export function useFeedPosition() {
  return useState('feed-position', () => ({ path: '', top: 0, expanded: false }))
}

export function useRecentArticles(featuredFirst = false) {
  return useFetch<ArticleSummary[]>(usePublicApi('feed/recent'), {
    key: featuredFirst ? 'public:highlights' : 'public:recent',
    query: { featuredFirst },
    default: () => [],
  })
}
