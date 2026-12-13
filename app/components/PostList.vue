<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import type { ArticleSummary } from '~/utils/notebook'

const { projectById } = usePortfolio()
defineProps<{ articles: ArticleSummary[], compact?: boolean }>()
</script>

<template>
  <div class="post-list" :class="{ compact }">
    <NuxtLink v-for="post in articles" :key="post.id" class="post-link" :to="'/articles/' + post.id">
      <time class="numerals" :datetime="post.date">{{ compact ? compactDate(post.date) : post.date.replaceAll('-', '.') }}</time>
      <div class="text">
        <h3>{{ post.title }}</h3>
        <p v-if="!compact && post.summary">{{ post.summary }}</p>
        <div v-if="!compact" class="tags">
          <span v-if="post.project" class="project">{{ projectById(post.project)?.name }}</span>
          <span v-for="tag in post.tags" :key="tag">#{{ tag }}</span>
        </div>
      </div>
      <ArrowUpRight class="arrow" :size="21" :stroke-width="1.6" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>

<style scoped>
.post-list { border-top: 1px solid var(--line); }
.post-link { display: grid; grid-template-columns: 124px minmax(0, 1fr) auto; align-items: baseline; gap: 22px; padding: 28px 0; border-bottom: 1px solid var(--line); }
time { color: var(--muted); font-size: 15px; }
h3 { font-size: clamp(19px, 2vw, 25px); font-weight: 600; letter-spacing: .01em; }
p { color: var(--secondary); margin-top: 8px; font-size: 15px; }
.tags { display: flex; flex-wrap: wrap; gap: 6px 15px; margin-top: 12px; font-size: 13px; color: var(--muted); overflow-wrap: anywhere; }
.tags .project { color: var(--accent); }
.arrow { align-self: center; color: var(--muted); transition: color .24s, transform .24s var(--ease); }
.post-link:hover .arrow { color: var(--accent); transform: translate(3px, -3px); }
.compact .post-link { padding: 20px 0; grid-template-columns: 70px 1fr auto; }
.compact h3 { font-size: clamp(17px, 1.55vw, 21px); font-weight: 550; }
@media (max-width: 700px) {
  .post-link { grid-template-columns: minmax(0, 1fr) auto; padding: 21px 0; gap: 6px; }
  .arrow { grid-column: 2; grid-row: 1; width: 17px; height: 17px; }
  .text { grid-column: 1 / -1; }
  time { font-size: 13px; }
  p { font-size: 14px; }
  .compact .post-link { grid-template-columns: 52px minmax(0, 1fr); padding: 18px 0; }
  .compact .text { grid-column: 2; }
  .compact .arrow { display: none; }
}
</style>
