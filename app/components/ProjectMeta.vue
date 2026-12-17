<script setup lang="ts">
import type { Project } from '~/utils/portfolio'

defineProps<{ project: Project }>()
</script>

<template>
  <span v-if="project.role || project.stack.length" class="project-meta">
    <span v-if="project.role">{{ project.role }}</span>
    <span v-if="project.stack.length">{{ project.stack.slice(0, 3).join(' · ') }}</span>
  </span>
</template>

<style scoped>
.project-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; color: var(--muted); font: 13px/1.7 var(--sans); overflow-wrap: anywhere; }
.project-meta span:first-child:not(:only-child) { color: var(--accent); }
</style>
