<script setup lang="ts">
import type { ArticleDetail } from '~/utils/notebook'

// 从专栏续读时，由阅读工具按正文高度定位。
definePageMeta({ scrollToTop: () => !history.state?.resumeReading })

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
