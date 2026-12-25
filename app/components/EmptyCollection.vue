<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
</script>

<template>
  <div class="empty-collection">
    <p><slot /></p>
    <NuxtLink class="text-link" to="/"><ArrowLeft :size="16" />返回首页</NuxtLink>
  </div>
</template>

<style scoped>
.empty-collection { border-top: 1px solid var(--line); padding-block: clamp(40px, 8svh, 86px); }
p { color: var(--secondary); }
a { margin-top: 18px; font-size: 14px; }
.text-link:hover svg { transform: translateX(-3px); }
</style>
