<script setup lang="ts">
import { ArrowUpRight, Rss } from '@lucide/vue'

const { site } = usePortfolio()
const { rssUrl } = publicSite(useRuntimeConfig().public, useRequestURL().origin)
const open = ref(false)
</script>

<template>
  <a href="/rss.xml" type="application/rss+xml" aria-haspopup="dialog" aria-label="RSS 订阅" @click.exact.prevent="open = true">
    <Rss :size="14" /><span>RSS<span class="label"> 订阅</span></span>
  </a>
  <ShowcaseDialog v-if="open" class="subscription" title="RSS 订阅" @close="open = false">
    <p>把下方地址粘贴到 RSS 阅读器，即可订阅新文章。</p>
    <div class="address">{{ rssUrl }}</div>
    <div class="actions">
      <ShareActions :url="rssUrl" :title="site.name + ' RSS'" />
      <a href="/rss.xml" target="_blank" rel="noopener">查看订阅源 <ArrowUpRight :size="15" /></a>
    </div>
  </ShowcaseDialog>
</template>

<style scoped>
.subscription { max-width: 490px; font: 14px/1.8 var(--sans); }
p { color: var(--secondary); text-wrap: balance; }
.address { font: 14px/1.6 var(--mono); overflow-wrap: anywhere; padding: 12px 14px; margin: 17px 0 9px; border-radius: 5px; background: var(--code); user-select: all; }
.actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 0 10px; }
.actions a { display: inline-flex; align-items: center; gap: 4px; color: var(--accent); min-height: 44px; }
@media (max-width: 450px) {
  .label { display: none; }
  .address { font-size: 13px; padding: 10px 12px; }
  .actions a { font-size: 13px; }
}
</style>
