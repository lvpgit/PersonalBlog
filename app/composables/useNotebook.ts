import type { ArticleSummary, Entry, ManagedSeries } from '~/utils/notebook'

// 管理页之间共用数据与刷新通知。进入新页面时重新读取，避免复用之前页面的旧列表。
async function useStudioList<T>(name: 'articles' | 'series', initial: T) {
  const list = useAsyncData('studio-' + name, () => $fetch<T>('/api/admin/' + name), {
    immediate: false, default: () => initial,
  })
  await list.execute()
  return list
}

export function useManagedArticles() {
  return useStudioList<Record<string, Entry<ArticleSummary>>>('articles', {})
}

export function useManagedSeries() {
  return useStudioList<ManagedSeries[]>('series', [])
}

export function useRecentArticles(featuredFirst = false) {
  return useFetch<ArticleSummary[]>(usePublicApi('feed/recent'), {
    key: featuredFirst ? 'public:highlights' : 'public:recent',
    query: { featuredFirst },
    default: () => [],
  })
}
