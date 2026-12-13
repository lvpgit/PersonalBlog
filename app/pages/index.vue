<script setup lang="ts">
import { ArrowRight, ArrowUpRight, Asterisk } from '@lucide/vue'

const { posts } = useNotebook()
const { featured, profile, isSample } = usePortfolio()
const nameLength = computed(() => [...profile.value.name].reduce((n, c) => n + (c.charCodeAt(0) < 128 ? .6 : 1), 0))
const greeting = computed(() => nameLength.value <= 3 ? '我是' : '')
const scale = computed(() => Math.max(.42, Math.min(1, 4.5 / (greeting.value.length + nameLength.value))))
useHead(() => ({ title: isSample.value ? undefined : [profile.value.name, profile.value.role].filter(Boolean).join(' · ') }))
</script>

<template>
  <div class="home">
    <div class="cover shell">
      <header class="intro">
        <div class="identity">
          <div v-if="profile.role || isSample" class="role">
            <span v-if="profile.role">{{ profile.role }}</span>
            <small v-if="isSample">示例资料</small>
          </div>
          <h1 :style="{ '--scale': scale }">{{ greeting }}{{ profile.name }}</h1>
          <p v-if="profile.intro" class="summary">{{ profile.intro }}</p>
        </div>
        <p v-if="profile.skills.length" class="skills">{{ profile.skills.slice(0, 4).join('  ·  ') }}</p>
        <ProfileLinks class="contacts" home />
      </header>

      <RibbonArt class="cover-art" />

      <section class="recent" aria-labelledby="recent-title">
        <h2 id="recent-title" class="rule-title">最近文章</h2>
        <NuxtLink v-for="post in posts.slice(0, 3)" :key="post.id" class="entry" :to="'/articles/' + post.id">
          <time class="numerals" :datetime="post.date">{{ compactDate(post.date) }}</time>
          <span>{{ post.title }}</span>
        </NuxtLink>
        <NuxtLink class="more" to="/articles">全部文章 <ArrowRight :size="18" :stroke-width="1.8" /></NuxtLink>
      </section>

      <NuxtLink v-if="featured" class="spotlight" :to="'/projects/' + featured.id">
        <span class="currently"><Asterisk aria-hidden="true" />代表项目</span>
        <span class="project">
          <strong>{{ featured.name }}</strong><span v-if="featured.title">{{ featured.title }}</span>
          <ArrowUpRight :size="21" :stroke-width="1.65" />
        </span>
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.home { overflow: clip; margin-top: calc(0px - var(--bar)); }
.cover {
  --height: clamp(650px, 100svh, 1100px);
  --art-size: min(62.5%, calc(var(--height) * .88));
  position: relative; display: grid; grid-template-columns: 47% 1fr; grid-template-rows: auto auto;
  align-content: center; min-height: var(--height); padding: calc(var(--bar) + 3svh) 0 3svh;
  row-gap: clamp(26px, min(4.6vw, 5.3svh), 62px);
}
.cover-art {
  position: absolute; width: var(--art-size); aspect-ratio: 1.09;
  top: 44%; transform: translateY(-50%); right: -1.7%;
}
.intro, .recent, .spotlight { position: relative; z-index: 1; }
.intro { grid-column: 1; min-width: 0; width: 91%; }
.role { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 15px; font-size: clamp(14px, 1.25vw, 20px); color: var(--accent); font-weight: 500; letter-spacing: .055em; margin-bottom: 6px; overflow-wrap: anywhere; }
.role small { font-size: .72em; color: var(--muted); border-left: 1px solid #a6bada; padding-left: 14px; line-height: 1.1; }
.intro h1 {
  font-family: var(--serif); font-weight: 600; font-size: calc(clamp(68px, min(7.7vw, 12svh), 124px) * var(--scale));
  line-height: 1.25; letter-spacing: -.035em; margin-left: -.06em;
  color: #142c52;
}
.summary {
  font: 500 clamp(16px, 1.44vw, 23px)/1.7 var(--serif);
  color: var(--secondary); letter-spacing: .035em; margin-top: clamp(8px, .9vw, 16px); text-wrap: balance;
}
.skills { font: 400 clamp(14px, 1.14vw, 18px)/1.6 var(--mono); color: var(--muted); margin-top: 7px; white-space: pre-wrap; }
.contacts { margin-top: clamp(8px, 1vw, 16px); }
.recent { grid-column: 1; }
.recent h2 { font-size: clamp(21px, 1.96vw, 31px); margin-bottom: clamp(7px, .8vw, 16px); font-weight: 650; }
.recent h2::after { background: linear-gradient(to right, #91abdb, #aec4ef88); }
.entry {
  display: grid; align-items: baseline; grid-template-columns: clamp(70px, 7.4vw, 116px) minmax(0, 1fr);
  padding-block: clamp(14px, min(1.45vw, 2.05svh), 27px); border-bottom: 1px solid var(--hairline);
}
.entry time { color: var(--secondary); font-size: clamp(14px, 1.31vw, 21px); }
.entry span {
  overflow-wrap: anywhere; text-wrap: balance; font-weight: 550; letter-spacing: .012em;
  font-size: clamp(16px, 1.73vw, 27px); line-height: 1.55; transition: transform .32s var(--ease);
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
}
.entry:is(:hover,:focus-visible) span { transform: translateX(5px); }
.more {
  display: inline-flex; align-items: center; gap: 10px; padding: 6px 0 4px; font-size: clamp(15px, 1.26vw, 20px);
  margin-top: clamp(17px, 1.85vw, 31px); color: var(--accent); font-weight: 500;
  border-bottom: 1.5px solid currentColor; letter-spacing: .04em;
}
.more svg, .project svg { transition: transform .25s var(--ease); }
.more:hover svg { transform: translateX(4px); }
.spotlight { max-width: 47%; position: absolute; right: 3%; bottom: clamp(32px, 5.5%, 67px); display: block; }
.currently { display: flex; gap: 10px; align-items: center; letter-spacing: .08em; font-size: clamp(13px, 1.14vw, 18px); }
.currently svg { margin-left: -3px; width: 1.55em; height: 1.55em; stroke: var(--accent); stroke-width: 1.6; transition: transform .65s var(--ease); }
.project { display: flex; align-items: center; gap: clamp(10px, 1.5vw, 24px); margin: 5px 0 0 1.85em; }
.project strong, .project span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.project strong { font: 600 clamp(32px, 3.7vw, 58px)/1.16 var(--latin); letter-spacing: -.05em; }
.project span {
  color: var(--secondary); font-size: clamp(15px, 1.45vw, 23px); letter-spacing: .06em;
  border-left: 1px solid #7388a9; padding-left: clamp(10px, 1.5vw, 24px); line-height: 1.16;
}
.spotlight:hover .project svg { transform: translate(3px, -3px); }
.spotlight:hover .currently svg { transform: rotate(120deg); }
@media (min-aspect-ratio: 9/5) and (min-width: 851px) {
  .cover { row-gap: 3.6svh; }
  .entry { padding-block: 1.9svh; }
  .more { margin-top: 2svh; }
}
@media (min-width: 851px) and (max-aspect-ratio: 6/5) {
  .cover { --height: 83vw; }
}
@media (max-width: 1020px) and (min-width: 851px) {
  .summary { font-size: 15px; }
  .entry { grid-template-columns: 66px 1fr; }
  .project { gap: 10px; margin-left: 8px; }
  .spotlight { right: 0; }
}
@media (max-width: 850px) {
  .cover { padding: var(--bar) 0 38px; display: block; min-height: auto; }
  .intro { width: 100%; padding-top: 16px; }
  .identity { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; min-height: 33vw; max-width: 44vw; }
  .intro h1 { font-size: calc(10vw * var(--scale)); }
  .summary { font-size: clamp(14px, 2.45vw, 18px); text-wrap: balance; letter-spacing: .02em; }
  .skills { max-width: 44vw; white-space: normal; }
  .contacts { max-width: 45vw; }
  .cover-art { width: 56vw; right: -6.5vw; top: calc(var(--bar) + 26vw); aspect-ratio: 1; }
  .recent { padding-top: 18px; }
  .recent h2 { font-size: clamp(20px, 3.6vw, 25px); }
  .entry { grid-template-columns: clamp(60px, 11vw, 80px) minmax(0, 1fr); padding-block: 18px; }
  .entry span { font-size: clamp(16px, 3.2vw, 21px); }
  .more { margin-top: 15px; }
  .spotlight { max-width: 100%; position: relative; width: fit-content; right: auto; bottom: auto; margin-top: 40px; }
  .currently { font-size: 14px; }
  .project { margin-left: 0; gap: 14px; }
  .project strong { font-size: clamp(33px, 6.5vw, 46px); }
  .project span { padding-left: 14px; }
}
@media (min-width: 521px) and (max-width: 850px) {
  .intro { display: flex; flex-direction: column; justify-content: center; min-height: 46vw; padding-top: 1vw; }
  .identity { min-height: auto; }
  .cover-art { top: calc(var(--bar) + 22vw); width: 49vw; right: -4vw; }
  .recent { padding-top: 3.5vw; }
}
@media (max-width: 520px) {
  .cover-art { top: calc(var(--bar) + 27vw); width: 61vw; right: -12vw; }
  .intro { padding-top: 14px; }
  .identity { min-height: 48vw; max-width: 47vw; }
  .role { font-size: min(3.5vw, 14px); letter-spacing: 0; gap: 4px 8px; }
  .role small { padding-left: 8px; font-size: 10px; }
  .intro h1 { font-size: calc(10.6vw * var(--scale)); }
  .summary { font-size: min(4vw, 15px); }
  .skills, .contacts { max-width: 100%; }
  .skills { margin-top: 6px; font-size: 13px; }
  .contacts { margin-top: 4px; }
  .entry { grid-template-columns: 57px minmax(0, 1fr); }
  .entry span { font-size: clamp(15px, 4.1vw, 18px); }
  .entry time { font-size: 13px; }
  .spotlight { margin-top: 32px; }
  .project { gap: 10px; }
  .project span { padding-left: 10px; font-size: 14px; }
}
@media (max-width: 350px) {
  .intro { padding-top: 6px; }
  .identity { min-height: 46vw; }
  .entry { grid-template-columns: 49px minmax(0, 1fr); padding-block: 11px; }
  .recent { padding-top: 12px; }
  .more { margin-top: 9px; }
  .entry span { letter-spacing: 0; }
  .spotlight { margin-top: 20px; }
}
</style>
