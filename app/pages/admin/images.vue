<script setup lang="ts">
import type { GallerySelection } from '~/utils/imageLibrary'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '图片库' })
const selected = shallowRef<GallerySelection>()
</script>

<template>
  <div>
    <ImageGallery @select="selected = $event" />
    <LazyImageDialog v-if="selected" :selection="selected" @close="selected = undefined" />
  </div>
</template>
