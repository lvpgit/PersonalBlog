<script setup lang="ts">
import { X, ZoomIn, ZoomOut } from '@lucide/vue'

const props = defineProps<{ src: string, alt: string, width?: number }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const viewport = ref<HTMLElement>()
const picture = ref<HTMLImageElement>()
const original = ref(false)
const canZoom = ref(false)

function measure() {
  // SVG 用图表的实际宽度，浏览器报告的固有宽度可能只有 300px。
  canZoom.value = (props.width || picture.value!.naturalWidth) > viewport.value!.clientWidth
}

// 长图按屏宽从上往下读，横向架构图直接展示原始细节。
function loaded() {
  const image = picture.value!
  original.value = image.naturalWidth > image.naturalHeight
  measure()
}

async function toggleZoom() {
  const area = viewport.value!
  const progress = area.scrollTop / (area.scrollHeight - area.clientHeight || 1)
  original.value = !original.value
  await nextTick()
  area.scrollTop = progress * (area.scrollHeight - area.clientHeight)
}

onMounted(() => {
  dialog.value?.showModal()
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  dialog.value?.close()
})
</script>

<template>
  <dialog ref="dialog" aria-label="查看大图" @close="emit('close')" @click.self="dialog?.close()">
    <header>
      <span>{{ alt || '图片' }}</span>
      <button v-if="canZoom" type="button" class="zoom" @click="toggleZoom">
        <component :is="original ? ZoomOut : ZoomIn" :size="17" />{{ original ? '适应宽度' : '原始尺寸' }}
      </button>
      <button type="button" class="icon-button" aria-label="关闭大图" @click="dialog?.close()"><X :size="20" /></button>
    </header>
    <div ref="viewport" class="viewport" tabindex="0" aria-label="图片区域" @click.self="dialog?.close()">
      <img ref="picture" :src="src" :alt="alt" :width="width" :class="{ original }" @load="loaded">
    </div>
  </dialog>
</template>

<style scoped>
dialog { width: fit-content; max-width: calc(100% - 56px); max-height: none; padding: 0; background: var(--panel, #f8faff); color: var(--ink); border: 0; border-radius: 14px; overflow: hidden; box-shadow: 0 20px 80px #11285244; }
dialog::backdrop { background: #142e5266; backdrop-filter: blur(7px); }
header, .zoom { display: flex; align-items: center; }
header { padding: 5px 8px 5px 20px; gap: 10px; font-size: 14px; border-bottom: 1px solid var(--line); }
header span { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; margin-right: auto; }
.zoom { flex: none; min-height: 44px; gap: 6px; color: var(--accent); }
.viewport { display: flex; overflow: auto; max-height: calc(100dvh - 120px); overscroll-behavior: contain; outline-offset: -3px; }
.viewport img { flex: none; margin: auto; }
.viewport img.original { max-width: none; }
@media (max-width: 700px) {
  dialog { max-width: 100%; border-radius: 0; }
  header { padding-left: 14px; gap: 8px; }
  .viewport { max-height: calc(100dvh - 55px); }
}
</style>
