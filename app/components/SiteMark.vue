<script setup lang="ts">
import { site } from '~/data/site'
</script>

<template>
  <NuxtLink class="site-mark" to="/" :aria-label="site.name + '首页'">
    <img src="/mark.svg" alt="" width="38" height="38">
    {{ site.name }}
  </NuxtLink>
</template>

<style scoped>
.site-mark {
  display: inline-flex; align-items: center; gap: .43em; font-size: clamp(23px, 2.05vw, 32px);
  font-weight: 700; letter-spacing: .03em; white-space: nowrap; line-height: 1.2;
}
.site-mark img { width: 1.24em; height: 1.24em; transition: transform .5s var(--ease); }
.site-mark:hover img { transform: rotate(90deg); }
</style>
