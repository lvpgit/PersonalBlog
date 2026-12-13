<script setup lang="ts">
useHead({ title: '归档' })
const { posts } = useNotebook()
const groups = computed(() => {
  const years = new Set(posts.value.map(p => p.date.slice(0, 4)))
  return [...years].map(year => ({ year, list: posts.value.filter(p => p.date.startsWith(year)) }))
})
</script>

<template>
  <div class="inner">
    <PageHeading title="归档" :description="'按时间翻阅全部 ' + posts.length + ' 篇文章。'" />
    <section v-for="group in groups" :key="group.year" class="archive-year">
      <h2>{{ group.year }}</h2>
      <PostList compact :articles="group.list" />
    </section>
  </div>
</template>

<style scoped>
.archive-year { display: grid; grid-template-columns: 18% 1fr; margin-top: 40px; }
.archive-year h2 { font: 500 clamp(34px, 3.5vw, 48px)/1.25 var(--latin); color: var(--accent); padding: 4px 0 16px; }
@media (max-width: 700px) { .archive-year { display: block; margin-top: 24px; } }
</style>
