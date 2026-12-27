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

// 集合页已经拿到了轻量列表，搜索先限定范围，再按当前结果计算各标签数量。
export function useDeskFilter<T>(items: Ref<T[]>, states: string[], state: (item: T) => string,
  matches: (item: T, keyword: string) => boolean) {
  const search = ref('')
  const filter = ref('全部')
  const matching = computed(() => {
    const term = search.value.trim().toLowerCase()
    return term ? items.value.filter(item => matches(item, term)) : items.value
  })
  const tabs = computed(() => {
    const counts: Record<string, number> = { 全部: matching.value.length }
    for (const label of states) counts[label] = 0
    for (const item of matching.value) counts[state(item)]!++
    return counts
  })
  const filtered = computed(() => filter.value === '全部' ? matching.value : matching.value.filter(item => state(item) === filter.value))
  return { search, filter, tabs, filtered }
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
