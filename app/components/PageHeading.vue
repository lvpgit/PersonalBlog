<script setup lang="ts">
defineProps<{ title: string, description?: string }>()
</script>

<template>
  <header class="page-heading">
    <h1 class="heading">{{ title }}</h1>
    <p v-if="description">{{ description }}</p>
  </header>
</template>

<style scoped>
.page-heading { margin-bottom: clamp(20px, 3vw, 32px); }
.page-heading p { color: var(--secondary); margin-top: 12px; font-size: clamp(15px, 1.2vw, 16px); }
</style>
