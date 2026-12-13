<script setup lang="ts">
import { site } from '~/data/site'

useHead({
  titleTemplate: title => title ? `${title} · ${site.name}` : `${site.name} · ${site.headline}`,
  meta: [{ name: 'description', content: site.description }],
})
</script>

<template>
  <NuxtLoadingIndicator color="#2057e9" :height="2" />
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
