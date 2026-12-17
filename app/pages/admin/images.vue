<script setup lang="ts">
import type { LibraryImage } from '~/utils/imageLibrary'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '图片库' })
const selected = shallowRef<LibraryImage>()
</script>

<template>
  <div class="desk">
    <ImageGallery @select="selected = $event" />
    <LazyImageDialog v-if="selected" :image="selected" @close="selected = undefined" />
  </div>
</template>
