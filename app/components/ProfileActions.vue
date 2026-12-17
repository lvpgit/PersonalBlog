<script setup lang="ts">
import { ArrowUpRight, Download, FileText } from '@lucide/vue'

defineProps<{ profile: Profile, showIntro?: boolean }>()
const showResume = ref(false)
const openResume = inject(previewResume, () => { showResume.value = true })
</script>

<template>
  <div class="contacts">
    <NuxtLink v-if="showIntro" to="/about">个人简介 <ArrowUpRight :size="16" /></NuxtLink>
    <a v-if="profile.resume" :href="profile.resume" download><Download :size="16" />下载简历</a>
    <button v-else-if="hasWebResume(profile)" aria-label="查看简历" aria-haspopup="dialog" :aria-expanded="showResume" @click="openResume">
      <FileText :size="16" />{{ showIntro ? '简历' : '查看简历' }}
    </button>
    <ProfileLinks />
    <LazyResumeDialog v-if="showResume" @close="showResume = false" />
  </div>
</template>

<style scoped>
.contacts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 22px; font-size: 14.5px; color: var(--ink); }
.contacts > :is(a, button) { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; }
.contacts > :is(a, button):first-child {
  color: var(--accent); background: var(--pale); padding: 0 15px; border-radius: 9px; font-weight: 500;
}
.contacts > :is(a, button):first-child:hover { background: #dce7fe; }
.contacts > :is(a, button):not(:first-child):hover { text-decoration: underline; text-underline-offset: .3em; }
svg { stroke-width: 1.5; }
.contacts > .profile-links { display: contents; font-size: inherit; gap: inherit; }
@media (max-width: 850px) {
  .contacts { column-gap: 18px; font-size: 14px; }
}
@media (max-width: 450px) {
  .contacts { column-gap: 14px; font-size: 13.5px; }
  .contacts > :is(a, button):first-child { padding-inline: 10px; }
  .contacts > :is(a, button), .contacts :deep(.profile-links :is(a, span)) { gap: 4px; }
}
@media (max-width: 365px) {
  .contacts { column-gap: 10px; font-size: 13px; }
}
</style>
