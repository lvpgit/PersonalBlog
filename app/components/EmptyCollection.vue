<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
</script>

<template>
  <div class="empty-collection">
    <p><slot /></p>
    <NuxtLink class="text-link" to="/"><ArrowLeft :size="16" />返回首页</NuxtLink>
    <img src="~/assets/mist.svg" width="502" height="270" alt="">
  </div>
</template>

<style scoped>
.empty-collection { position: relative; border-top: 1px solid var(--line); padding-block: clamp(40px, 8svh, 86px); }
p { color: var(--secondary); }
a { margin-top: 18px; font-size: 14px; }
.text-link:hover svg { transform: translateX(-3px); }
img { position: absolute; top: 50%; right: 0; transform: translateY(-50%); width: min(40%, 340px); height: auto; opacity: .72; }
</style>
