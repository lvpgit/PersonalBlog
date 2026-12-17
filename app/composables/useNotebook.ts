import type { ArticleSummary, Entry } from '~/utils/notebook'

export function useManagedArticles() {
  return useAsyncData('studio-articles', () => $fetch<Record<string, Entry<ArticleSummary>>>('/api/admin/articles'))
}

export function useRecentArticles(featuredFirst = false) {
  return useFetch<ArticleSummary[]>(usePublicApi('feed/recent'), {
    key: featuredFirst ? 'public:highlights' : 'public:recent',
    query: { featuredFirst },
    default: () => [],
  })
}
