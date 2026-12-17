<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'

const { profile, identity, isSample, selected, groups } = useResume()
const about = computed(() => profile.value ? '关于我' : '关于本站')
const { data: posts, error } = await useRecentArticles()
if (error.value) throw error.value
usePublicHead(() => ({
  path: '/about',
  title: !profile.value || isSample.value ? about.value : '关于' + profile.value.name,
  description: isSample.value ? undefined : profile.value?.intro || profile.value?.role,
}))
</script>

<template>
  <Showcase portrait :title="identity.name" :subtitle="identity.role" :image="profile?.avatar || ''">
    <template #kicker>{{ about }} <em v-if="isSample">示例资料</em></template>
    <template v-if="identity.intro" #summary><p>{{ identity.intro }}</p></template>
    <template v-if="profile && hasProfileActions(profile)" #links><ProfileActions :profile="profile" /></template>

    <p v-if="profile?.bio" class="text">{{ profile.bio }}</p>
    <section v-if="profile?.skills.length" class="row">
      <h2>技术栈</h2>
      <p class="skills">{{ profile.skills.join(' · ') }}</p>
    </section>
    <div v-if="groups.length" class="history">
      <section v-for="group in groups" :key="group.type" class="row">
        <h2>{{ group.label }}</h2>
        <ExperienceList :items="group.items" />
      </section>
    </div>
    <section v-if="selected.length" class="row work">
      <header>
        <h2>代表项目</h2>
        <NuxtLink to="/projects">全部项目 <ArrowRight :size="15" /></NuxtLink>
      </header>
      <div>
        <ProjectSummary v-for="project in selected" :key="project.id" :project="project" />
      </div>
    </section>
    <section v-if="posts.length" class="row">
      <header>
        <h2>技术文章</h2>
        <NuxtLink to="/articles">全部文章 <ArrowRight :size="15" /></NuxtLink>
      </header>
      <PostList :articles="posts" terse />
    </section>
  </Showcase>
</template>

<style scoped>
.text { white-space: pre-line; color: var(--secondary); line-height: 1.95; text-wrap: pretty; margin: -18px 0 44px; }
.skills { color: var(--muted); word-spacing: .1em; line-height: 1.9; }
.row { display: grid; grid-template-columns: 22% minmax(0, 1fr); padding-block: 27px 32px; border-top: 1px solid var(--line); }
h2 { font-size: 20px; line-height: 1.6; }
header a { display: inline-flex; gap: 6px; align-items: center; color: var(--muted); font-size: 13px; min-height: 32px; }
header a:hover { color: var(--accent); }
.row .timeline { margin: 0; }
.row .rows { margin-block: -15px; }
@media (max-width: 700px) {
  .row { display: block; padding-block: 22px 26px; }
  .row > h2, header { margin-bottom: 14px; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .text { margin-block: -12px 32px; }
  .row .rows { margin-block: -9px; }
}
</style>
