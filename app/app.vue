<script setup lang="ts">
const { site } = usePortfolio()
const route = useRoute()
const studio = computed(() => route.path.startsWith('/admin'))
// 客户端切换页面或撤回内容时，公开页的 head 被移除，要恢复默认限制。
if (import.meta.client) useSeoMeta({ robots: 'noindex, nofollow' })
useHead(() => {
  const { name, headline, logo } = site.value
  const suffix = route.path === '/' ? `${name} · ${headline}` : name
  return {
    titleTemplate: title => title ? `${title} · ${suffix}` : suffix,
    link: [{ rel: 'icon', href: logo || (studio.value ? '/mark.svg' : '/stamp.svg') }],
  }
})
</script>

<template>
  <NuxtLoadingIndicator :color="studio ? '#2057e9' : 'var(--accent)'" :height="2" />
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
