interface PublicPage {
  path: string
  title?: string
  description?: string
  image?: string
  imageAlt?: string
  published?: string
  noindex?: boolean
}

// 只接受当前公开页面的数据。管理端复用首页和关于页做预览时，不生成分享信息。
export function usePublicHead(read: () => PublicPage | null | undefined) {
  const { site, statsEnabled } = usePortfolio()
  const { origin, rssUrl, allowIndex } = publicSite(useRuntimeConfig().public, useRequestURL().origin)
  const preview = useRoute().path.startsWith('/admin')
  const page = computed(read)
  const url = computed(() => page.value ? origin + page.value.path : '')

  if (import.meta.client && !import.meta.dev && !preview && statsEnabled.value) {
    usePageView(() => page.value?.path)
  }

  useHead(() => {
    if (preview) return {}
    const current = page.value
    if (!current) return { title: '页面不存在' }

    const { name, headline } = site.value
    const title = current.title || name + ' · ' + headline
    const description = current.description?.trim() || site.value.description || headline
    const image = current.image && new URL(current.image, origin).href
    const alt = current.imageAlt || title
    const published = current.published
    return {
      title: current.title,
      link: [
        { rel: 'canonical', href: url.value },
        { rel: 'alternate', type: 'application/rss+xml', title: name + ' RSS', href: rssUrl },
      ],
      meta: [
        { name: 'robots', content: allowIndex && !current.noindex ? 'index, follow' : 'noindex, nofollow' },
        { name: 'description', content: description },
        { property: 'og:site_name', content: name },
        { property: 'og:locale', content: 'zh_CN' },
        { property: 'og:type', content: published ? 'article' : 'website' },
        { property: 'og:url', content: url.value },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        ...(published ? [{ property: 'article:published_time', content: published }] : []),
        { name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        ...(image ? [
          { property: 'og:image', content: image },
          { property: 'og:image:alt', content: alt },
          { name: 'twitter:image', content: image },
          { name: 'twitter:image:alt', content: alt },
        ] : []),
      ],
    }
  })
  return url
}
