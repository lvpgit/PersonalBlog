import type { ArticleSummary } from '~/utils/notebook'

export function useNotebook() {
  const posts = useState<ArticleSummary[]>('posts', () => [])
  async function refreshPosts() {
    posts.value = await $fetch<ArticleSummary[]>('/api/articles')
  }
  return { posts, refreshPosts }
}
