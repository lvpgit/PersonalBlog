<script setup lang="ts">
// A small, scalable line illustration for each project.
const props = defineProps<{ project: string, cover?: string }>()
const seed = computed(() => parseInt(props.project.slice(0, 6), 16) || 0)
</script>

<template>
  <div class="artwork" :class="project" aria-hidden="true">
    <img v-if="cover" :src="cover" loading="lazy" alt="">
    <svg v-else width="240" height="160" viewBox="0 0 240 160" fill="none" stroke="currentColor" stroke-width=".95">
      <g v-if="project === 'needle'" transform="translate(120 80) rotate(-10)">
        <ellipse v-for="i in 34" :key="i" :transform="'rotate(' + (i - 1) * 5.3 + ')'" rx="65" ry="28" />
      </g>
      <g v-else-if="project === 'folio'" transform="translate(120 80) scale(1 .67)">
        <rect v-for="i in 22" :key="i" :transform="'translate(0 ' + (i - 11) * 2.5 + ') rotate(' + (21 + i * 1.55) + ')'"
          x="-54" y="-54" width="108" height="108" rx="5" />
      </g>
      <g v-else-if="project === 'rill'">
        <path v-for="i in 24" :key="i"
          :d="`M24 ${70 + i} Q56 ${i * 4 - 22} 99 ${67 + i} T178 ${82 + i * .4} L216 ${25 + 3.3 * i}`" />
      </g>
      <g v-else transform="translate(120 80) scale(1 .72)">
        <ellipse v-for="i in 30" :key="i" :rx="52 + seed % 14" :ry="14 + (seed % 19)"
          :cx="14 + (seed % 15)" :transform="'rotate(' + i * (9 + seed % 6) + ')'" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.artwork { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; aspect-ratio: 1.6; border-radius: 10px; overflow: hidden;
  color: #315de3; background: radial-gradient(ellipse at 35% 18%,#f6faff,#d7e2fa); }
.folio { color: #08766c; background: radial-gradient(ellipse at 35% 18%,#effbf6,#cfe8e5); }
.rill { color: #b0522b; background: radial-gradient(ellipse at 35% 18%,#fff8ec,#f9dfd2); }
.public-site .artwork { border-radius: 9px; }
.public-site .artwork:has(svg) { background: var(--art-background, color-mix(in srgb, currentColor 5%, transparent)); }
.public-site .artwork svg { stroke-width: 1.25; }
img { width: 100%; height: 100%; object-fit: cover; }
svg { width: 100%; height: auto; transition: transform .5s var(--ease); }
a:hover svg { transform: scale(1.06); }
</style>
