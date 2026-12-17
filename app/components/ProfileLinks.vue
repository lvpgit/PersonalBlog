<script setup lang="ts">
import { ArrowUpRight, Mail } from '@lucide/vue'

const { profile, isSample } = usePortfolio()
</script>

<template>
  <div v-if="profile && (profile.email || profile.github || profile.website)" class="profile-links">
    <span v-if="isSample" title="示例邮箱"><Mail :size="16" />{{ profile.email }}</span>
    <a v-else-if="profile.email" :href="'mailto:' + profile.email">
      <Mail :size="16" />{{ profile.email }}
    </a>
    <div v-if="profile.github || profile.website" class="external">
      <a v-if="profile.github" :href="profile.github" target="_blank" rel="noopener noreferrer">GitHub <ArrowUpRight :size="16" /></a>
      <a v-if="profile.website" :href="profile.website" target="_blank" rel="noopener noreferrer">更多作品 <ArrowUpRight :size="16" /></a>
    </div>
  </div>
</template>

<style scoped>
.profile-links { display: flex; flex-wrap: wrap; gap: 6px 24px; font-size: 14.5px; }
.external { display: flex; gap: inherit; }
a, span { display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow-wrap: anywhere; min-height: 34px; line-height: 1.55; }
svg { stroke-width: 1.5; }
span { color: var(--muted); }
@media print { .profile-links { font-size: 13px; } }
a:hover { text-decoration: underline; text-underline-offset: .32em; }
</style>
