<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'

const { profile, isSample, featured } = usePortfolio()
useHead(() => ({ title: isSample.value ? '关于我' : '关于' + profile.value.name }))
</script>

<template>
  <div class="inner about">
    <div>
      <header>
        <p class="kicker">关于我 <span v-if="isSample">示例资料</span></p>
        <h1 class="heading">{{ profile.name }}</h1>
        <p v-if="profile.role" class="role">{{ profile.role }}</p>
        <p v-if="profile.skills.length" class="skills">{{ profile.skills.join(' · ') }}</p>
        <ProfileLinks v-if="profile.email || profile.github || profile.website" class="contacts" />
      </header>
      <div v-if="profile.intro || profile.bio" class="text">
        <p v-if="profile.intro">{{ profile.intro }}</p>
        <p v-if="profile.bio">{{ profile.bio }}</p>
      </div>
      <section v-if="featured" class="work">
        <h2 class="rule-title">代表项目</h2>
        <NuxtLink :to="'/projects/' + featured.id">
          <strong>{{ featured.name }}</strong><span v-if="featured.title">{{ featured.title }}</span>
          <ArrowUpRight :size="19" />
        </NuxtLink>
        <p v-if="featured.summary">{{ featured.summary }}</p>
      </section>
      <div class="links">
        <NuxtLink class="text-link" to="/projects">全部项目 <ArrowUpRight :size="16" /></NuxtLink>
        <NuxtLink class="text-link" to="/articles">技术文章 <ArrowUpRight :size="16" /></NuxtLink>
      </div>
    </div>
    <div class="illus"><RibbonArt class="small-art" /></div>
  </div>
</template>

<style scoped>
.about { display: grid; grid-template-columns: minmax(0, 1.3fr) 1fr; gap: 5%; align-items: start; }
.kicker { color: var(--accent); font-size: 15px; letter-spacing: .08em; }
.kicker span { color: var(--muted); border-left: 1px solid var(--line); padding-left: 14px; margin-left: 10px; font-size: 13px; }
.heading { margin: 10px 0; }
.role { color: var(--secondary); font-size: clamp(18px, 1.5vw, 22px); }
.skills { font: 15px/1.85 var(--mono); color: var(--muted); margin-top: 7px; }
.contacts { margin-top: 12px; }
.text { margin-top: 30px; font-size: clamp(16px, 1.3vw, 18px); line-height: 2; white-space: pre-line; }
.text p + p { margin-top: 12px; }
.work { margin-top: 34px; }
.work h2 { font-size: 18px; font-weight: 550; }
.work a { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 16px; margin-top: 16px; overflow-wrap: anywhere; }
.work strong { font: 600 clamp(26px, 2.6vw, 34px)/1.3 var(--latin); letter-spacing: -.035em; }
.work p { color: var(--secondary); margin-top: 10px; line-height: 1.9; }
.links { display: flex; gap: 28px; margin-top: 30px; }
.illus { position: sticky; top: 10vh; aspect-ratio: 1; }
.small-art { position: absolute; inset: 0; }
@media (max-width: 760px) {
  .about { display: block; position: relative; }
  header { position: relative; z-index: 1; }
  .heading, .role, .kicker { max-width: 61%; }
  .skills { margin-top: 20px; }
  .illus { width: min(44%, 180px); position: absolute; right: -3%; top: 20px; }
}
</style>
