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
.page-heading { margin-bottom: clamp(24px, 3.6vw, 54px); }
.page-heading p { color: var(--secondary); margin-top: 12px; font-size: clamp(15px, 1.2vw, 18px); }
</style>
