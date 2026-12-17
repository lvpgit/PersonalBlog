<script setup lang="ts">
import type { ArticleLink } from '~/utils/notebook'
import type { Project } from '~/utils/portfolio'

const id = String(useRoute().params.id)
const { data: project, error } = await useFetch<Project & { records: ArticleLink[] }>(usePublicApi('projects/' + encodeURIComponent(id)), {
  key: 'public:project:' + id,
})
if (error.value && error.value.statusCode !== 404) throw error.value
if (!project.value && import.meta.server) setResponseStatus(404)

const shareUrl = usePublicHead(() => {
  const item = project.value
  if (!item) return
  return {
    path: '/projects/' + item.id,
    title: [item.name, item.title].filter(Boolean).join(' · '),
    description: item.summary?.trim() || item.title || item.stack.join(' · ') || item.name,
    image: item.cover,
    imageAlt: item.name + ' 项目封面',
  }
})
</script>

<template>
  <ProjectDetails v-if="project" :project="project" :records="project.records">
    <ShareActions :url="shareUrl" :title="project.name" />
  </ProjectDetails>
  <MissingItem v-else />
</template>
