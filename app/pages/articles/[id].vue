<script setup lang="ts">
import type { ArticleDetail } from '~/utils/notebook'

// 续读和正文搜索由阅读工具定位。
definePageMeta({ scrollToTop: () => !history.state?.resumeReading && !history.state?.findText })

const id = String(useRoute().params.id)
const { data: post, error } = await useFetch<ArticleDetail>(usePublicApi('articles/' + encodeURIComponent(id)), {
  key: 'public:article:' + id,
})
if (error.value && error.value.statusCode !== 404) throw error.value
if (!post.value && import.meta.server) setResponseStatus(404)
</script>

<template>
  <ArticleReader :post="post" />
</template>
