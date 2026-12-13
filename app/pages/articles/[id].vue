<script setup lang="ts">
import { ArrowLeft, ArrowRight } from '@lucide/vue'
import type { Article } from '~/utils/notebook'

const { projectById } = usePortfolio()
const { posts } = useNotebook()
const route = useRoute()
const { data: post, error } = await useFetch<Article>(() => '/api/articles/' + route.params.id, {
  key: 'article:' + route.params.id,
})
if (error.value && error.value.statusCode !== 404) throw error.value
if (!post.value && import.meta.server) setResponseStatus(404)
const project = computed(() => projectById(post.value?.project))
const links = computed(() => {
  const series = posts.value.filter(p => p.project === post.value?.project).reverse()
  const i = series.findIndex(p => p.id === post.value?.id)
  return [
    { label: '上一篇', article: series[i - 1] },
    { label: '下一篇', article: series[i + 1] },
  ].filter(link => link.article)
})
useHead(() => ({ title: post.value?.title ?? '文章' }))
</script>

<template>
  <div v-if="post" class="inner reading">
    <NuxtLink class="back" to="/articles"><ArrowLeft :size="17" /> 全部文章</NuxtLink>
    <ArticleBody :post="post" />
    <footer>
      <NuxtLink v-if="project" class="text-link" :to="'/projects/' + project.id">
        {{ project.name }} · 全部开发记录 <ArrowRight :size="16" />
      </NuxtLink>
      <nav v-if="links.length" aria-label="继续阅读">
        <NuxtLink v-for="{ article, label } in links" :key="label" :to="'/articles/' + article?.id">
          <span>{{ label }}</span>{{ article?.title }}
        </NuxtLink>
      </nav>
    </footer>
  </div>
  <MissingItem v-else />
</template>

<style scoped>
.reading { max-width: var(--reading-width); padding-top: clamp(32px, 4vw, 68px); }
footer { margin-top: 28px; border-top: 1px solid var(--line); padding-top: 24px; }
nav { display: flex; gap: 28px; justify-content: space-between; }
.text-link + nav { margin-top: 20px; }
.text-link { overflow-wrap: anywhere; }
nav a { overflow-wrap: anywhere; font-size: 16px; font-weight: 500; }
nav span { display: block; color: var(--muted); font-size: 13px; margin-bottom: 4px; }
@media (max-width: 600px) { nav { flex-direction: column; gap: 18px; } }
</style>
