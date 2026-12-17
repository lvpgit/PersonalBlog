<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'

const { data: highlights, error } = await useRecentArticles(true)
if (error.value) throw error.value
const heading = computed(() => {
  if (!highlights.value.some(p => p.featured)) return '最近文章'
  return highlights.value.every(p => p.featured) ? '精选文章' : '精选与近作'
})
const { featured, profile, identity, isSample } = usePortfolio()
const hasIntro = computed(() => hasProfileIntro(profile.value))
useHead(() => ({ title: !profile.value || isSample.value ? undefined : [profile.value.name, profile.value.role].filter(Boolean).join(' · ') }))
</script>

<template>
  <div class="home shell">
    <header class="intro">
      <div class="identity">
        <img v-if="profile?.avatar" class="avatar" :src="profile.avatar" :alt="identity.name + '的头像'" width="78" height="78">
        <div class="title-line" :class="{ long: identity.name.length > 9 }">
          <h1>{{ identity.name }}</h1>
          <span v-if="identity.role" class="role">{{ identity.role }}</span>
        </div>
      </div>
      <p v-if="identity.intro" class="summary">{{ identity.intro }}</p>
      <p v-if="profile?.skills.length" class="skills">{{ profile.skills.slice(0, 4).join(' · ') }}</p>
      <ProfileActions v-if="profile && (hasIntro || hasProfileActions(profile))" :profile="profile" :show-intro="hasIntro" />
      <img class="cover-art" src="~/assets/mist.svg" width="502" height="270" alt="">
    </header>

    <div v-if="highlights.length || featured" class="panels">
      <section v-if="featured" aria-labelledby="project-title">
        <header>
          <h2 id="project-title">代表项目</h2>
          <NuxtLink to="/projects">全部项目 <ArrowRight :size="16" /></NuxtLink>
        </header>
        <ProjectSummary class="spotlight" :project="featured" />
      </section>
      <section v-if="highlights.length" class="recent" aria-labelledby="recent-title">
        <header>
          <h2 id="recent-title">{{ heading }}</h2>
          <NuxtLink to="/articles">全部文章 <ArrowRight :size="16" /></NuxtLink>
        </header>
        <PostList :articles="highlights" compact />
      </section>
    </div>
  </div>
</template>

<style scoped>
.intro {
  position: relative; padding-block: clamp(42px, 7.8svh, 88px) clamp(50px, 9.5svh, 106px);
  padding-right: 46%; overflow-wrap: anywhere;
}
.intro:only-child { padding-block: clamp(96px, 24svh, 300px); }
.identity { display: flex; align-items: center; gap: 20px; font-size: 17px; }
.avatar { border-radius: 50%; flex: none; object-fit: cover; }
h1 { font-size: clamp(46px, 4.6vw, 64px); line-height: 1.28; }
.long h1 { font-size: clamp(26px, 4vw, 43px); word-break: break-all; text-wrap: balance; }
.summary { font-size: 18px; line-height: 1.84; color: var(--secondary); margin-top: 20px; text-wrap: pretty; }
.skills { color: var(--muted); margin-top: 4px; word-spacing: .08em; }
.contacts { margin-top: 24px; }
.cover-art { position: absolute; width: 46%; height: auto; top: 48%; right: 0; transform: translateY(-50%); pointer-events: none; }
.panels { display: grid; grid-template-columns: minmax(0, .88fr) minmax(0, 1fr); gap: 8%; margin-bottom: clamp(50px, 8svh, 110px); }
.panels > section:only-child { grid-column: 1 / -1; }
.panels header, .panels header a { display: flex; align-items: center; justify-content: space-between; }
.panels header { gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
h2 { font-size: 22px; letter-spacing: .01em; }
.panels header a { color: var(--muted); font-size: 14px; gap: 7px; min-height: 40px; }
.panels header a:hover { color: var(--accent); }
.panels header svg { transition: transform .22s var(--ease); }
.panels header a:hover svg { transform: translateX(3px); }
.spotlight { padding: 19px 0 8px; }
@media (max-width: 1060px) {
  .panels { gap: 5%; }
  .identity { gap: 14px; }
  .avatar { width: 62px; height: 62px; }
  .summary { font-size: 16px; }
  .skills, .identity { font-size: 15px; }
  h2 { font-size: 20px; }
}
@media (max-width: 750px) {
  .intro { display: grid; grid-template-columns: minmax(0, 1fr) 34%; align-items: center; padding: 30px 0 36px; }
  .intro > :not(.identity, .cover-art) { grid-column: 1 / -1; }
  .identity { gap: 12px; }
  .avatar { width: 52px; height: 52px; }
  .cover-art { position: static; grid-area: 1 / 2; width: 100%; transform: none; }
  .intro:only-child { display: block; padding-block: 12svh 48px; }
  .intro:only-child .cover-art { width: min(100%, 440px); margin: 6svh auto 0; }
  .summary { margin-top: 14px; }
  .skills { font-size: 14px; }
  .contacts { margin-top: 16px; }
  .contacts :deep(.profile-links:has(> :nth-child(2))) { display: flex; gap: inherit; }
  .panels { display: block; margin-bottom: 44px; }
  .panels section + section { margin-top: 23px; }
  .panels header { padding-bottom: 7px; }
  .spotlight { padding: 17px 0 6px; }
}
@media (max-width: 500px) {
  h1 { font-size: clamp(36px, 10vw, 43px); }
  .intro { padding-block: 22px 30px; }
  .identity:has(.long) { align-items: flex-start; }
  .intro:has(.avatar, .long) { display: block; }
  .intro:not(:only-child):has(.avatar, .long) .cover-art { display: none; }
  .summary { font-size: clamp(14px, 3.95vw, 16px); }
  h2 { font-size: 19px; }
  .panels header a { font-size: 13px; }
}
</style>
