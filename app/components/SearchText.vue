<script setup lang="ts">
const props = defineProps<{ text: string, words: string[] }>()
const parts = computed(() => highlightParts(props.text, props.words))
</script>

<template>
  <template v-for="(part, index) in parts" :key="index">
    <mark v-if="index % 2">{{ part }}</mark><template v-else>{{ part }}</template>
  </template>
</template>

<style scoped>
mark { color: var(--ink); background: var(--selection); border-radius: 2px; }
</style>
