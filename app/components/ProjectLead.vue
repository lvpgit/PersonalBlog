<script setup lang="ts">
import { ArrowUpRight, BookOpen } from '@lucide/vue'
import type { ArticleLink } from '~/utils/notebook'

defineProps<{ article: ArticleLink, direction?: string }>()
</script>

<template>
  <NuxtLink class="project-lead" :to="'/articles/' + article.id">
    <span class="label"><BookOpen :size="17" />代表文章<template v-if="direction"> · {{ direction }}</template></span>
    <strong>{{ article.title }}</strong>
    <time :datetime="article.date">{{ article.date.replaceAll('-', '.') }}</time>
    <ArrowUpRight class="arrow" :size="19" />
  </NuxtLink>
</template>

<style scoped>
.project-lead {
  container-type: inline-size;
  display: grid; grid-template-columns: auto 1fr auto auto; align-items: center; gap: 9px 20px;
  padding: 19px 22px; border-radius: 10px; background: linear-gradient(108deg, #e5efff, #eff5ff);
  color: var(--ink); border: 1px solid #d5e3f9;
}
.label, .arrow { color: var(--accent); }
.label { display: inline-flex; align-items: center; gap: 7px; font-size: 14px; }
strong { min-width: 0; overflow-wrap: anywhere; font: 550 19px/1.6 var(--serif); }
time { color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
.arrow { transition: transform .2s var(--ease); }
.project-lead:hover { border-color: #9bb8f0; color: var(--accent); }
.project-lead:hover .arrow { transform: translate(2px, -2px); }
@container (max-width: 660px) {
  .label { grid-column: 1 / 3; grid-row: 1; font-size: 13px; }
  time { grid-column: 3 / -1; grid-row: 1; justify-self: end; }
  strong { grid-column: 1 / 4; grid-row: 2; font-size: 17px; }
  .arrow { grid-column: 4; grid-row: 2; }
}
@media (max-width: 700px) {
  .project-lead { gap: 7px 6px; padding: 13px 14px; }
}
</style>
