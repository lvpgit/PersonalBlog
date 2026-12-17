<script setup lang="ts">
import { ArrowUpRight, Printer } from '@lucide/vue'

const { profile, isSample, selected, groups } = useResume()
function printResume() { window.print() }
</script>

<template>
  <ShowcaseDialog v-if="profile" id="cv" :title="isSample ? '示例简历' : '个人简历'">
    <h2>{{ profile.name }}<small v-if="profile.role">{{ profile.role }}</small></h2>
    <p v-if="isSample" class="notice">示例资料</p>
    <p v-if="profile.skills.length">{{ profile.skills.join(' · ') }}</p>
    <ProfileLinks />
    <p v-if="profile.intro">{{ profile.intro }}</p>
    <p v-if="profile.bio && !isSample">{{ profile.bio }}</p>
    <template v-for="group in groups" :key="group.type">
      <h3>{{ group.label }}</h3>
      <ExperienceList :items="group.items" />
    </template>
    <template v-if="selected.length">
      <h3>代表项目</h3>
      <p v-for="p in selected" :key="p.id">
        <NuxtLink :to="'/projects/' + p.id"><strong>{{ p.name }}</strong><ArrowUpRight :size="14" /></NuxtLink>
        {{ p.summary || p.title }}
        <ProjectMeta :project="p" />
      </p>
    </template>
    <button class="print-link" @click="printResume"><Printer :size="17" />打印简历</button>
  </ShowcaseDialog>
</template>

<style scoped>
#cv h2 { font: 540 34px/1.5 var(--serif); }
#cv h2 small { font-size: 17px; font-weight: 400; margin-left: 12px; font-family: var(--sans); }
#cv p { font-size: 14px; color: var(--secondary); margin-top: 8px; white-space: pre-line; }
#cv p a { margin-right: 6px; }
@media screen {
  #cv p a { color: var(--accent); }
  #cv p a svg { display: inline; vertical-align: middle; margin-left: 3px; }
}
#cv .project-meta { margin-top: 3px; }
#cv .notice { display: none; }
#cv .timeline { margin-top: 14px; }
#cv > h3 { margin-top: 22px; padding-bottom: 7px; border-bottom: 1px solid var(--line); }
.print-link { display: inline-flex; align-items: center; color: var(--accent); min-height: 36px; gap: 8px; margin-top: 20px; font-size: 15px; }
@media (max-width: 700px) { #cv h2 { font-size: 28px; } }
</style>

<style>
@media print {
  body:has(#cv[open]) *:not(:has(#cv), #cv, #cv *) { display: none; }
  html:has(#cv[open]), body:has(#cv[open]) .public-site { background: white; overflow: visible; }
  #cv[open] { display: block; width: 100%; max-height: none; margin: 0; inset: 0 auto auto 0; position: absolute; border: none; box-shadow: none; background: white; overflow: visible; padding: 0; }
  #cv[open]::backdrop { background: white; }
  #cv h3 { break-after: avoid; }
  #cv p { orphans: 3; widows: 3; }
  #cv p:has(.project-meta) { break-inside: avoid; }
  #cv[open] button, #cv[open] p svg { display: none; }
  #cv[open] .profile-links { gap: 0 18px; }
  #cv[open] .notice { display: block; }
  #cv a[href^="http"]::after { content: attr(href); }
}
</style>
