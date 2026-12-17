<script setup lang="ts">
const { site } = usePortfolio()
const route = useRoute()
useHead(() => {
  const { name, headline, description, logo } = site.value
  const suffix = route.path === '/' ? `${name} · ${headline}` : name
  return {
    titleTemplate: title => title ? `${title} · ${suffix}` : suffix,
    meta: [{ name: 'description', content: description }],
    link: [{ rel: 'icon', href: logo || '/mark.svg' }],
  }
})
</script>

<template>
  <NuxtLoadingIndicator color="#2057e9" :height="2" />
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
