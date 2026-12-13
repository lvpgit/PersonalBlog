<script setup lang="ts">
import { ArrowUpRight, Mail } from '@lucide/vue'

defineProps<{ home?: boolean }>()
const { profile, isSample } = usePortfolio()
</script>

<template>
  <div class="profile-links">
    <NuxtLink v-if="home" to="/about" class="about-link">个人简介 <ArrowUpRight :size="16" /></NuxtLink>
    <span v-if="isSample" title="示例邮箱"><Mail :size="16" />{{ profile.email }}</span>
    <a v-else-if="profile.email" :href="'mailto:' + profile.email">
      <Mail :size="16" />{{ profile.email }}
    </a>
    <a v-if="profile.github" :href="profile.github" target="_blank" rel="noopener noreferrer">GitHub <ArrowUpRight :size="16" /></a>
    <a v-if="profile.website" :href="profile.website" target="_blank" rel="noopener noreferrer">更多作品 <ArrowUpRight :size="16" /></a>
  </div>
</template>

<style scoped>
.profile-links { display: flex; flex-wrap: wrap; align-items: center; gap: 3px clamp(15px, 1.65vw, 28px); font-size: clamp(14px, 1.15vw, 18px); }
a, span { display: inline-flex; align-items: center; gap: 6px; overflow-wrap: anywhere; min-height: 34px; line-height: 1.55; }
span { color: var(--muted); }
a, .about-link { color: var(--accent); }
a:hover { text-decoration: underline; text-underline-offset: .32em; }
@media (max-width: 520px) {
  .profile-links { font-size: 13px; gap: 0 16px; }
  a, span { min-height: 34px; gap: 4px; }
  svg { width: 15px; }
}
@media (max-width: 350px) {
  .profile-links { gap: 0 10px; }
}
</style>
