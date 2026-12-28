<script setup lang="ts">
import type { GallerySelection } from '~/utils/imageLibrary'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '图片库' })
const selected = shallowRef<GallerySelection>()
const gallery = ref<{ load: (notice: string) => Promise<void> }>()

function changed(notice: string) {
  selected.value = undefined
  gallery.value?.load(notice)
}
</script>

<template>
  <div>
    <ImageGallery ref="gallery" @select="selected = $event" />
    <LazyImageDialog v-if="selected" :selection="selected" @changed="changed" @close="selected = undefined" />
  </div>
</template>
