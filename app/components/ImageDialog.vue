<script setup lang="ts">
import { ArrowLeft, ArrowUpRight, CodeXml, Copy, Globe, Images, LockKeyhole, Maximize2, X } from '@lucide/vue'
import { imageName, imageSize, imageStatus, usageCount, usageLabel, usagePath, type LibraryImage } from '~/utils/imageLibrary'

const props = defineProps<{ image?: LibraryImage, current?: string }>()
const emit = defineEmits<{ select: [url: string], close: [] }>()
const dialog = ref<HTMLDialogElement>()
const selected = shallowRef(props.image)
const currentUses = computed(() => selected.value?.usages.filter(u => u.kind !== 'history') ?? [])
const history = computed(() => selected.value?.usages.filter(u => u.kind === 'history').sort((a, b) => b.revisionId - a.revisionId) ?? [])
const dimensions = ref('')
const copied = ref('')
const manual = ref('')
let lastTile: HTMLElement | null = null

function choose(image: LibraryImage) {
  lastTile = document.activeElement as HTMLElement
  selected.value = image
  nextTick(() => dialog.value?.querySelector<HTMLButtonElement>('.use')?.focus())
}

function back() {
  selected.value = undefined
  dimensions.value = ''
  nextTick(() => lastTile?.focus({ preventScroll: true }))
}

function measure(event: Event) {
  const img = event.target as HTMLImageElement
  dimensions.value = img.naturalWidth + ' × ' + img.naturalHeight
}

async function copy(markdown: boolean) {
  const url = selected.value!.url
  const text = markdown ? '![图片说明](' + url + ')' : url
  copied.value = manual.value = ''
  try {
    await navigator.clipboard.writeText(text)
    copied.value = markdown ? '已复制 Markdown' : '已复制站内地址'
  } catch {
    manual.value = text
  }
}

onMounted(() => dialog.value!.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="image-dialog" aria-labelledby="gallery-title"
      @cancel.prevent="emit('close')">
      <header>
        <button v-if="selected && !image" type="button" class="icon-button" aria-label="返回图库" @click="back"><ArrowLeft :size="20" /></button>
        <Images v-else :size="21" />
        <h2 id="gallery-title">{{ selected ? '图片详情' : '从图库选择' }}</h2>
        <button v-if="selected && !image" type="button" class="primary use" @click="emit('select', selected.url)">使用此图</button>
        <button type="button" class="icon-button close" aria-label="关闭图片库" autofocus @click="emit('close')"><X :size="21" /></button>
      </header>
      <div v-if="!image" v-show="!selected" class="collection">
        <ImageGallery picking :current="current" @select="choose" />
      </div>
      <div v-if="selected" class="detail">
        <div class="canvas">
          <img :src="selected.url" :alt="imageName(selected)" @load="measure">
          <a class="expand" :href="selected.url" target="_blank" rel="noopener" aria-label="查看原图" title="查看原图"><Maximize2 :size="16" /></a>
        </div>
        <div class="info">
          <h3>{{ imageName(selected) }}</h3>
          <p class="metadata">
            {{ selected.url.slice(-3).toUpperCase() }}
            <template v-if="dimensions"> · {{ dimensions }}</template>
            · {{ imageSize(selected.bytes) }}
          </p>
          <p class="metadata">{{ localDate(new Date(selected.uploadedAt)).replaceAll('-', '.') }} · {{ usageCount(selected) }}</p>
          <p v-if="imageStatus(selected) !== '公开引用'" class="private"><LockKeyhole :size="14" />目前仅自己可见</p>
          <template v-if="image">
            <div class="copies">
              <button type="button" class="secondary" @click="copy(false)"><Copy :size="15" />复制地址</button>
              <button type="button" class="secondary" @click="copy(true)"><CodeXml :size="16" />复制 Markdown</button>
            </div>
            <input v-if="manual" class="manual" :value="manual" readonly aria-label="手动复制" @focus="($event.target as HTMLInputElement).select()">
            <p v-else-if="copied" class="copied" role="status">{{ copied }}</p>
          </template>
          <div class="locations">
            <h4>引用位置 <span>{{ selected.usages.length }}</span></h4>
            <p v-if="!selected.usages.length" class="metadata">暂未被已保存的内容引用。</p>
            <template v-for="(uses, index) in [currentUses, history]" :key="index">
              <component :is="index ? 'details' : 'div'" v-if="uses.length" :open="index && !currentUses.length || undefined">
                <summary v-if="index">历史版本 · {{ uses.length }}</summary>
                <NuxtLink v-for="u in uses" :key="u.kind + u.target + u.revisionId" class="location"
                  :to="usagePath(u)" :target="!image ? '_blank' : undefined">
                  <span>{{ u.title }}</span>
                  <small>
                    <Globe v-if="u.visible" :size="13" /><LockKeyhole v-else :size="13" />
                    {{ usageLabel(u) }} · {{ u.visible ? '公开' : '仅自己可见' }}
                  </small>
                  <ArrowUpRight :size="16" />
                </NuxtLink>
              </component>
            </template>
          </div>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.image-dialog {
  --pad: clamp(20px, 2.3vw, 30px);
  width: min(1000px, 94vw); padding: 0; border: 0; max-width: none; max-height: 90dvh;
  border-radius: 18px; color: var(--ink); box-shadow: 0 28px 110px #10295136;
  background: white; overscroll-behavior: contain;
}
.image-dialog::backdrop { background: #142a4947; backdrop-filter: blur(6px); }
header, .copies, .private, small { display: flex; align-items: center; }
header { position: sticky; top: 0; z-index: 1; gap: 12px; padding: 12px 16px 12px var(--pad); background: white; border-bottom: 1px solid var(--line); }
header > svg { color: var(--accent); }
header button:first-child { margin-left: -12px; }
h2 { font: 600 23px/1.4 var(--serif); }
.use, .close { margin-left: auto; }
.use + .close { margin-left: 0; }
.collection { padding: 16px var(--pad) var(--pad); height: min(74dvh, 710px); overflow-y: auto; }
.detail { display: grid; grid-template-columns: minmax(0, 1fr) clamp(345px, 36vw, 375px); }
.canvas, .info { height: min(68dvh, 610px); }
.canvas { position: relative; display: grid; place-items: center; background: #f0f4fa; padding: 20px; }
.canvas img { width: 100%; height: 100%; object-fit: contain; min-height: 0; }
.expand { position: absolute; right: 14px; bottom: 14px; display: grid; place-items: center; width: 35px; height: 35px; border: 1px solid var(--line); border-radius: 9px; background: #fffffff2; }
.info { padding: var(--pad); overflow: auto; overflow-wrap: anywhere; }
h3 { font-size: 19px; font-weight: 550; line-height: 1.55; margin-bottom: 8px; }
.metadata, small, h4 span, .private, .copied { font-size: 13px; color: var(--muted); font-weight: 400; }
.private, small { gap: 6px; }
.private { color: #895018; margin-top: 6px; }
.copies { flex-wrap: wrap; gap: 8px; margin-top: 18px; }
.copies button { font-size: 13px; padding: 8px 12px; min-height: 37px; gap: 6px; }
.manual { width: 100%; margin-top: 8px; }
.copied { margin-top: 8px; color: #166754; }
.locations { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--line); }
h4 { font-size: 15px; font-weight: 550; margin-bottom: 10px; }
h4 span { margin-left: 6px; }
summary { cursor: pointer; padding: 13px 0; color: var(--secondary); font-size: 14px; }
.location { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 3px 10px; padding: 12px 0; font-size: 14px; }
.location > svg { grid-area: 1 / 2 / 3 / 3; color: var(--muted); }
.location + .location, .locations div + details { border-top: 1px solid var(--hairline); }
@media (max-width: 760px) {
  .image-dialog { --pad: 18px; width: 100%; height: 100dvh; max-height: 100dvh; border-radius: 0; }
  header { gap: 7px; padding: 9px 10px 9px var(--pad); }
  h2 { font-size: 21px; }
  .primary { padding: 8px 13px; min-height: 37px; }
  .collection { height: calc(100dvh - 63px); }
  .detail { display: block; }
  .canvas { height: clamp(180px, 38dvh, 380px); padding: 14px; }
  .info { height: auto; padding-bottom: 46px; }
  .locations { margin-top: 18px; padding-top: 16px; }
}
@media (max-width: 360px) {
  .image-dialog { --pad: 14px; }
  .copies button { padding-inline: 9px; }
}
</style>
