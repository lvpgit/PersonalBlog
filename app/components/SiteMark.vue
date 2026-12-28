<script setup lang="ts">
defineProps<{ stamp?: boolean }>()
const { site } = usePortfolio()
</script>

<template>
  <NuxtLink class="site-mark" to="/" :aria-label="site.name + '首页'">
    <img :src="thumbnailUrl(site.logo) || (stamp ? '/stamp.svg' : '/mark.svg')" :class="{ custom: site.logo }" alt="" width="38" height="38">
    <span>{{ site.name }}</span>
  </NuxtLink>
</template>

<style scoped>
.site-mark {
  min-width: 0; display: inline-flex; align-items: center; gap: .43em; font-size: clamp(23px, 2.05vw, 32px);
  font-weight: 700; letter-spacing: .03em; white-space: nowrap; line-height: 1.2;
}
.site-mark span { overflow: hidden; text-overflow: ellipsis; max-width: min(32vw, 12em); }
.site-mark img { flex: none; width: 1.24em; height: 1.24em; transition: transform .5s var(--ease); }
.site-mark .custom { object-fit: contain; border-radius: .25em; }
.public-site .site-mark img:not(.custom) { width: 1.08em; height: 1.08em; transform: rotate(-4deg); filter: url(#theme-stamp); }
.site-mark:hover img:not(.custom) { transform: rotate(90deg); }
</style>
