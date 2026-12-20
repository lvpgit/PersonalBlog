<script setup lang="ts">
defineProps<{ number: number }>()
</script>

<template>
  <span class="volume" aria-hidden="true">
    <svg viewBox="0 0 86 104" fill="none" stroke="currentColor">
      <path d="M13 5H74V93H13a4 4 0 0 0 0 8H76V10" />
      <path d="M9 97V9a4 4 0 0 1 4-4m0 92h60M18 5v88" />
      <path d="M55 5v22l5-4 5 4V5Z" fill="currentColor" />
      <path v-for="i in 5" :key="i" :d="`M18 ${77 + i * 3} Q33 ${55 + i * 5} 51 ${71 + i * 3} T74 ${69 + i * 3}`" opacity=".45" />
    </svg>
    <span class="numerals">{{ String(number).padStart(2, '0') }}</span>
  </span>
</template>

<style scoped>
.volume { display: block; width: 80px; position: relative; color: var(--folio); }
svg { width: 100%; display: block; stroke-linejoin: round; stroke-width: 1.35; }
.numerals { position: absolute; inset: 28% 14% auto 22%; text-align: center; font-size: 25px; line-height: 1.4; }
@media (max-width: 650px) {
  .volume { width: 55px; }
  .numerals { font-size: 18px; }
}
</style>
