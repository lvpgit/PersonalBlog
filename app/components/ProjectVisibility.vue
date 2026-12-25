<script setup lang="ts">
import type { Project } from '~/utils/portfolio'

const props = defineProps<{ project?: Project, hidden: boolean, publishedCount?: number, highlight?: boolean }>()
const { featured, projects } = usePortfolio()
const next = computed(() => projects.value.find(p => p.id !== props.project?.id))
</script>

<template>
  <template v-if="project && project.hidden !== hidden">
    <template v-if="publishedCount">项目和 {{ publishedCount }} 篇已发布文章将一起{{ hidden ? '隐藏' : '公开' }}。</template>
    <template v-else>本次仅{{ hidden ? '隐藏' : '公开' }}项目，暂无已发布的关联文章。</template>
    <template v-if="!hidden">草稿和已撤回的文章仍不公开。</template>
    <template v-else>本项目草稿的定时发布将取消。</template>
  </template>
  <template v-else-if="hidden">项目和关联文章仅自己可见，准备好后可在「项目管理」公开。</template>
  <template v-else-if="!project">创建后访客就能查看项目，文章草稿仍仅自己可见。</template>
  <template v-else>保存后，访客可以看到最新的项目信息。</template>
  <template v-if="hidden && project && project.id === featured?.id">
    <template v-if="next">首页代表项目将改为「{{ next.name }}」。</template>
    <template v-else>首页将不再展示代表项目。</template>
  </template>
  <template v-else-if="!hidden && !featured">这是首个公开项目，将自动成为首页代表项目。</template>
  <template v-else-if="!hidden && highlight && featured && featured.id !== project?.id">它将替换「{{ featured.name }}」成为首页代表项目。</template>
</template>
