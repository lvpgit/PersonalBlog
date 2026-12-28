<script setup lang="ts">
import type { GallerySelection } from '~/utils/imageLibrary'

definePageMeta({ layout: 'studio', middleware: 'author' })
const route = useRoute()
const checking = computed(() => route.query.view === 'check')
useHead(() => ({ title: checking.value ? '配图检查' : '图片库' }))
const selected = shallowRef<GallerySelection>()
const gallery = ref<{ load: (notice: string) => Promise<void> }>()

function changed(notice: string) {
  selected.value = undefined
  gallery.value?.load(notice)
}
</script>

<template>
  <LazyReferenceCheck v-if="checking" pictures />
  <div v-else>
    <ImageGallery ref="gallery" @select="selected = $event" />
    <LazyImageDialog v-if="selected" :selection="selected" @changed="changed" @close="selected = undefined" />
  </div>
</template>
