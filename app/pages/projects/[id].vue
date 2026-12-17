<script setup lang="ts">
import type { ArticleLink } from '~/utils/notebook'
import type { Project } from '~/utils/portfolio'

const id = String(useRoute().params.id)
const { data: project, error } = await useFetch<Project & { records: ArticleLink[] }>(usePublicApi('projects/' + encodeURIComponent(id)), {
  key: 'public:project:' + id,
})
if (error.value && error.value.statusCode !== 404) throw error.value
if (!project.value && import.meta.server) setResponseStatus(404)

useHead(() => ({ title: project.value?.name ?? '项目' }))
</script>

<template>
  <ProjectDetails v-if="project" :project="project" :records="project.records" />
  <MissingItem v-else />
</template>
