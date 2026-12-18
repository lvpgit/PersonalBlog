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

    <div v-if="profile?.bio || profile?.skills.length || groups.length" class="profile-paper">
      <div v-if="profile?.bio || profile?.skills.length" class="bio">
        <p v-if="profile.bio" class="text">{{ profile.bio }}</p>
        <section v-if="profile.skills.length">
          <h2>技术栈</h2>
          <ul class="skills">
            <li v-for="skill in profile.skills" :key="skill">{{ skill }}</li>
          </ul>
        </section>
      </div>
      <div v-if="groups.length" class="history">
        <section v-for="group in groups" :key="group.type">
          <h2>{{ group.label }}</h2>
          <ExperienceList class="compact" :items="group.items" />
        </section>
      </div>
    </div>
    <section v-if="selected.length" class="work">
      <header class="section-title">
        <h2>代表项目</h2>
        <NuxtLink to="/projects">全部项目 <ArrowRight :size="15" /></NuxtLink>
      </header>
      <div class="picks">
        <ProjectSummary v-for="project in selected" :key="project.id" :project="project" />
      </div>
    </section>
    <section v-if="posts.length" class="posts">
      <header class="section-title">
        <h2>技术文章</h2>
        <NuxtLink to="/articles">全部文章 <ArrowRight :size="15" /></NuxtLink>
      </header>
      <PostList :articles="posts" terse />
    </section>
  </Showcase>
</template>

<style scoped>
.profile-paper { display: grid; grid-template-columns: 46% minmax(0, 1fr); column-gap: 8%; border-top: 1px solid var(--rule); padding-top: 37px; }
.profile-paper > :only-child { grid-column: 1 / -1; max-width: 42em; }
.text { white-space: pre-line; color: var(--secondary); font: 500 16.5px/1.97 var(--serif); text-wrap: pretty; }
.text + section { margin-top: 26px; }
.profile-paper h2 { color: var(--accent); font-size: 17px; letter-spacing: .07em; margin-bottom: 12px; }
.skills { display: flex; flex-wrap: wrap; gap: 9px; padding: 0; list-style: none; }
.skills li { overflow-wrap: anywhere; padding: 4px 11px; color: var(--accent); background: var(--pale); border-radius: 3px; font-size: 13.5px; }
.history section + section { margin-top: 23px; padding-top: 23px; border-top: 1px solid var(--line); }
.work, .posts { margin-top: 48px; }
.work + .posts { margin-top: 22px; }
.picks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 7%; }
.picks > :nth-child(n+3) { border-top: 1px solid var(--line); }
@media (max-width: 960px) {
  .profile-paper, .picks { column-gap: 5%; }
  .text { font-size: 15.5px; }
}
@media (max-width: 760px) {
  .profile-paper, .picks { display: block; }
  .profile-paper { padding-top: 24px; }
  .text + section, .history section + section { margin-top: 20px; }
  .history section + section { padding-top: 20px; }
  .bio + .history, .work, .posts { margin-top: 30px; }
  .picks > :nth-child(2) { border-top: 1px solid var(--line); }
  .skills { gap: 7px; }
  .skills li { font-size: 13px; padding: 3px 9px; }
}
</style>
