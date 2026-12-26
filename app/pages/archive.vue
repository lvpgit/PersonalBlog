<script setup lang="ts">
import type { ArticleArchive } from '~/utils/notebook'

const route = useRoute()
const year = computed(() => /^\d{4}$/.test(String(route.query.year)) ? Number(route.query.year) : undefined)
const { data: archive, error } = await useFetch<ArticleArchive>(usePublicApi('feed/archive'), {
  key: 'public:archive', query: { year },
})
const total = computed(() => archive.value?.years.reduce((sum, row) => sum + row.total, 0) ?? 0)
usePublicHead(() => {
  const selected = year.value === archive.value?.year ? year.value : undefined
  return {
    path: selected ? '/archive?year=' + selected : '/archive',
    title: selected ? selected + ' 年归档' : '归档',
    description: '按年份翻阅已发布的技术笔记与项目记录。',
    noindex: Boolean(error.value),
  }
})
</script>

<template>
  <div class="inner">
    <PageHeading title="归档" :description="total ? '按时间翻阅全部 ' + total + ' 篇文章。' : ''" />
    <p v-if="error" class="empty">暂时无法加载归档，请稍后再试。</p>
    <template v-else-if="archive?.years.length">
      <nav class="years numerals" aria-label="按年份浏览">
        <NuxtLink v-for="row in archive.years" :key="row.year" :to="{ path: '/archive', query: { year: row.year } }"
          :aria-label="row.year + ' 年，' + row.total + ' 篇'" :aria-current="archive.year === row.year ? 'true' : 'false'">
          {{ row.year }} <small>{{ row.total }}</small>
        </NuxtLink>
      </nav>
      <section class="archive-year" :aria-label="archive.year + ' 年的文章'">
        <h2>{{ archive.year }}</h2>
        <PostList compact :articles="archive.items" />
      </section>
    </template>
    <EmptyCollection v-else>暂时没有可归档的文章。</EmptyCollection>
  </div>
</template>

<style scoped>
.years { display: flex; flex-wrap: wrap; gap: 10px 26px; border-bottom: 1px solid var(--line); }
.years a { padding: 9px 0 13px; border-bottom: 2px solid transparent; color: var(--muted); }
.years a:hover, .years [aria-current=true] { color: var(--accent); }
.years [aria-current=true] { border-color: currentColor; }
small { font-size: 12px; vertical-align: super; }
.archive-year { display: grid; grid-template-columns: 22% minmax(0, 1fr); margin-top: 26px; }
.archive-year h2 { position: sticky; top: calc(var(--nav-height) + 18px); align-self: start; font-size: 25px; padding: 13px 0 16px; }
@media (max-width: 700px) { .archive-year { display: block; margin-top: 19px; }
  .archive-year h2 { position: static; font-size: 22px; padding-block: 0 6px; } }
</style>
