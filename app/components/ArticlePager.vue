<script setup lang="ts">
import { ArrowLeft, ArrowRight } from '@lucide/vue'

const props = defineProps<{ page: number, pages: number }>()
const route = useRoute()
const numbers = computed(() => {
  const start = Math.max(2, Math.min(props.page - 1, props.pages - 3))
  const end = Math.min(props.pages - 1, start + 2)
  const middle = Array.from({ length: end - start + 1 }, (_, i) => start + i)
  return [1, ...middle, props.pages]
})
function to(page: number) {
  return { path: route.path, query: { ...route.query, page: page === 1 ? undefined : page } }
}
</script>

<template>
  <nav v-if="pages > 1" class="pager numerals" aria-label="文章分页">
    <NuxtLink v-if="page > 1" :to="to(page - 1)" aria-current="false" rel="prev"><ArrowLeft :size="16" /> 上一页</NuxtLink>
    <span v-else aria-disabled="true"><ArrowLeft :size="16" /> 上一页</span>
    <div class="numbers">
      <template v-for="(n, i) in numbers" :key="n">
        <span v-if="i && n - numbers[i - 1]! > 1" aria-hidden="true">…</span>
        <span v-if="n === page" aria-current="page">{{ n }}</span>
        <NuxtLink v-else :to="to(n)" aria-current="false" :aria-label="'第 ' + n + ' 页'">{{ n }}</NuxtLink>
      </template>
    </div>
    <span class="compact">{{ page }} / {{ pages }}</span>
    <NuxtLink v-if="page < pages" :to="to(page + 1)" aria-current="false" rel="next">下一页 <ArrowRight :size="16" /></NuxtLink>
    <span v-else aria-disabled="true">下一页 <ArrowRight :size="16" /></span>
  </nav>
</template>

<style scoped>
.pager, .numbers, a, span { display: flex; align-items: center; gap: 8px; }
.pager { justify-content: space-between; margin-top: 30px; font-size: 15px; }
.numbers { gap: 3px; }
a, span { justify-content: center; min-height: 42px; }
.numbers a, [aria-current=page] { width: 42px; border-radius: 50%; }
a:hover { color: var(--accent); }
.numbers a:hover { background: var(--pale); }
[aria-current=page] { background: var(--accent); color: var(--on-accent); }
[aria-disabled], .numbers [aria-hidden] { color: var(--muted); opacity: .6; }
.compact { display: none; }
@media (max-width: 580px) {
  .pager { margin-top: 20px; font-size: 14px; }
  .compact { display: flex; }
  .numbers { display: none; }
}
</style>
