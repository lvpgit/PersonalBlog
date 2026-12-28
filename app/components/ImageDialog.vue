<script setup lang="ts">
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, CodeXml, Copy, Globe, Images, LockKeyhole, Maximize2, RotateCcw, Trash2, X } from '@lucide/vue'
import { localDrafts } from '~/utils/localDrafts'
import { imageName, imageSize, imageStatus, usageCount, usageLabel, usagePath, type GallerySelection } from '~/utils/imageLibrary'

const props = defineProps<{ selection?: GallerySelection, current?: string }>()
const emit = defineEmits<{ select: [url: string], close: [], changed: [notice: string] }>()
const { send } = useStudio()
const actions = { TRASH: '移入回收站', RESTORE: '恢复图片', PURGE: '彻底删除' } as const
type Action = keyof typeof actions
const confirming = ref<Action>()
const busy = ref(false)
const error = ref('')
const dialog = ref<HTMLDialogElement>()
const view = shallowRef(props.selection)
const selected = computed(() => view.value?.items[view.value.index])
const info = ref<HTMLElement>()
const currentUses = computed(() => selected.value?.usages.filter(u => !u.revisionId) ?? [])
const history = computed(() => selected.value?.usages.filter(u => u.revisionId).sort((a, b) => b.revisionId - a.revisionId) ?? [])
const dimensions = ref('')
const copied = ref('')
const manual = ref('')
let lastTile: HTMLElement | null = null

watch(selected, () => {
  copied.value = manual.value = dimensions.value = error.value = ''
  info.value?.scrollTo(0, 0)
  dialog.value?.scrollTo(0, 0)
})

function step(offset: number) {
  const { items, index } = view.value!
  if (items[index + offset]) view.value = { items, index: index + offset }
}

function onKeydown(event: KeyboardEvent) {
  if (busy.value || confirming.value || !selected.value || event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLInputElement) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    step(event.key === 'ArrowLeft' ? -1 : 1)
  }
}

function choose(result: GallerySelection) {
  lastTile = document.activeElement as HTMLElement
  view.value = result
  nextTick(() => dialog.value?.querySelector<HTMLButtonElement>('.use')?.focus())
}

function back() {
  view.value = undefined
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
    if (selected.value?.url === url) copied.value = markdown ? '已复制 Markdown' : '已复制站内地址'
  } catch {
    if (selected.value?.url === url) manual.value = text
  }
}

async function change(action: Action) {
  const image = selected.value!
  busy.value = true
  error.value = ''
  try {
    if (action !== 'RESTORE') {
      const drafts = await localDrafts().catch(() => null)
      if (!drafts) {
        error.value = '无法检查本机暂存稿，请允许浏览器使用本机存储后重试。'
        return
      }
      if (drafts.some(draft => draft.form.body.includes(image.url))) {
        error.value = '当前浏览器的本机暂存稿仍在使用这张图片，请先处理暂存稿。'
        return
      }
    }
    const path = image.url.replace('/api/media/', 'admin/images/') + '/actions'
    await send(path, { action, version: image.version }, 'POST')
    emit('changed', { TRASH: '图片已移入回收站，可随时恢复。', RESTORE: '图片已恢复，原地址不变。', PURGE: '图片及其缓存已彻底删除。' }[action])
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    busy.value = false
    confirming.value = undefined
  }
}

onMounted(() => dialog.value!.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="image-dialog" aria-labelledby="gallery-title"
      @keydown="onKeydown" @cancel.prevent="!busy && emit('close')">
      <header>
        <button v-if="selected && !selection" type="button" class="icon-button" aria-label="返回图库" @click="back"><ArrowLeft :size="20" /></button>
        <Images v-else :size="21" />
        <h2 id="gallery-title">{{ selected ? '图片详情' : '从图库选择' }}</h2>
        <button v-if="selected && !selection" type="button" class="primary use" @click="emit('select', selected.url)">使用此图</button>
        <button type="button" class="icon-button close" aria-label="关闭图片库" :disabled="busy" autofocus @click="emit('close')"><X :size="21" /></button>
      </header>
      <div v-if="!selection" v-show="!selected" class="collection">
        <ImageGallery picking :current="current" @select="choose" />
      </div>
      <div v-if="selected" class="detail">
        <div class="canvas">
          <img :key="selected.url" :src="selected.url" :alt="imageName(selected)" @load="measure">
          <div v-if="view && view.items.length > 1" class="paging">
            <button type="button" class="icon-button" aria-label="上一张图片" title="上一张（←）" :disabled="busy || !view.index" @click="step(-1)">
              <ChevronLeft :size="18" />
            </button>
            <span aria-live="polite">{{ view.index + 1 }} / {{ view.items.length }}</span>
            <button type="button" class="icon-button" aria-label="下一张图片" title="下一张（→）"
              :disabled="busy || view.index === view.items.length - 1" @click="step(1)">
              <ChevronRight :size="18" />
            </button>
          </div>
          <a class="expand" :href="selected.url" target="_blank" rel="noopener" aria-label="查看原图" title="查看原图"><Maximize2 :size="16" /></a>
        </div>
        <div ref="info" class="info">
          <h3>{{ imageName(selected) }}</h3>
          <p class="metadata">
            {{ selected.url.slice(-3).toUpperCase() }}
            <template v-if="dimensions"> · {{ dimensions }}</template>
            · {{ imageSize(selected.bytes) }}
          </p>
          <p class="metadata">{{ localDate(new Date(selected.uploadedAt)).replaceAll('-', '.') }} · {{ usageCount(selected) }}</p>
          <p v-if="imageStatus(selected) !== '公开引用'" class="private"><LockKeyhole :size="14" />目前仅自己可见</p>
          <template v-if="selection && !selected.trashedAt">
            <div class="copies">
              <button type="button" class="secondary" @click="copy(false)"><Copy :size="15" />复制地址</button>
              <button type="button" class="secondary" @click="copy(true)"><CodeXml :size="16" />复制 Markdown</button>
            </div>
            <input v-if="manual" class="manual" :value="manual" readonly aria-label="手动复制" @focus="($event.target as HTMLInputElement).select()">
            <p v-else-if="copied" class="copied" role="status">{{ copied }}</p>
          </template>
          <div v-if="selected.trashedAt" class="locations">
            <h4>图片回收站</h4>
            <p class="metadata">{{ localDate(new Date(selected.trashedAt)).replaceAll('-', '.') }} 移入。恢复后即可再次选用，原地址不变。</p>
            <div class="copies">
              <button type="button" class="primary" :disabled="busy" @click="change('RESTORE')"><RotateCcw :size="15" />恢复图片</button>
              <button type="button" class="secondary danger" :disabled="busy || !!selected.usages.length" @click="confirming = 'PURGE'"><Trash2 :size="15" />彻底删除</button>
            </div>
          </div>
          <div v-else :key="selected.url" class="locations">
            <h4>引用位置 <span>{{ selected.usages.length }}</span></h4>
            <p v-if="!selected.usages.length" class="metadata">暂未被已保存的内容引用。</p>
            <p v-else-if="selection" class="metadata">仍有引用的图片不能移入回收站。</p>
            <button v-if="selection && !selected.usages.length" type="button" class="trash-action" @click="confirming = 'TRASH'">
              <Trash2 :size="15" />移入回收站
            </button>
            <template v-for="(uses, index) in [currentUses, history]" :key="index">
              <component :is="index ? 'details' : 'div'" v-if="uses.length" :open="index && !currentUses.length || undefined">
                <summary v-if="index">历史版本 · {{ uses.length }}</summary>
                <p v-else-if="history.length" class="current-label">当前引用 · {{ uses.length }}</p>
                <NuxtLink v-for="u in uses" :key="u.kind + u.target + u.revisionId" class="location"
                  :to="usagePath(u)" :target="!selection ? '_blank' : undefined">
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
          <p v-if="error" role="alert" class="error-text">
            {{ error }} <button type="button" class="text-link" @click="emit('changed', '')">刷新图片库</button>
          </p>
        </div>
      </div>
      <ConfirmAction v-if="selected && confirming" :action="actions[confirming]" :name="imageName(selected)" :busy="busy"
        :danger="confirming === 'PURGE'" @cancel="confirming = undefined" @confirm="change(confirming!)">
        <template v-if="confirming === 'PURGE'">将永久删除原图和它的缓存，无法恢复。请确认其他设备上的未同步草稿也不再使用此图。</template>
        <template v-else>移入后不能再选用，原图会保留，可随时恢复。请留意其他设备上的未同步草稿。</template>
      </ConfirmAction>
    </dialog>
  </Teleport>
</template>

<style scoped>
.image-dialog {
  --pad: clamp(20px, 2.3vw, 30px);
  width: min(1000px, 94vw); padding: 0; border: 0; max-width: none; max-height: 90dvh;
  border-radius: 14px; font-family: var(--sans); color: var(--ink); box-shadow: 0 24px 90px #19366730;
  background: white; overscroll-behavior: contain;
}
.image-dialog::backdrop { background: #142a4947; backdrop-filter: blur(6px); }
header, .copies, .private, small { display: flex; align-items: center; }
header { position: sticky; top: 0; z-index: 1; gap: 12px; padding: 12px 16px 12px var(--pad); background: white; border-bottom: 1px solid var(--line); }
header > svg { color: var(--accent); }
header button:first-child { margin-left: -12px; }
h2 { font-size: 18px; font-weight: 600; }
.use { min-height: 36px; border-radius: 8px; padding: 7px 14px; font-size: 14px; }
.use, .close { margin-left: auto; }
.use + .close { margin-left: 0; }
.collection { padding: 16px var(--pad) var(--pad); height: min(74dvh, 710px); overflow-y: auto; }
.detail { display: grid; grid-template-columns: minmax(0, 1fr) clamp(345px, 36vw, 375px); }
.canvas, .info { height: min(68dvh, 610px); }
.canvas { position: relative; display: grid; place-items: center; background: var(--paper); padding: 18px 18px 62px; }
.canvas img { width: 100%; height: 100%; object-fit: contain; min-height: 0; min-width: 0; }
.paging { position: absolute; bottom: 11px; display: flex; align-items: center; gap: 6px; color: var(--secondary); }
.paging span { font-size: 13px; min-width: 54px; text-align: center; font-variant-numeric: tabular-nums; }
.paging button { width: 38px; height: 38px; }
.paging button:hover:not(:disabled) { background: white; }
.expand { position: absolute; right: 14px; bottom: 14px; display: grid; place-items: center; width: 35px; height: 35px; border: 1px solid var(--line); border-radius: 9px; background: #fffffff2; }
.info { padding: var(--pad); overflow: auto; overflow-wrap: anywhere; }
h3 { font-size: 17px; font-weight: 600; line-height: 1.55; margin-bottom: 8px; }
.metadata, small, h4 span, .private, .copied { font-size: 13px; color: var(--muted); font-weight: 400; }
.private, small { gap: 6px; }
.private { color: #895018; margin-top: 6px; }
.copies { flex-wrap: wrap; gap: 8px; margin-top: 18px; }
.copies button { border-radius: 8px; font-size: 13px; padding: 8px 12px; min-height: 37px; gap: 6px; }
.manual { width: 100%; margin-top: 8px; }
.copied { margin-top: 8px; color: #166754; }
.trash-action { display: inline-flex; align-items: center; gap: 6px; margin-top: 13px; font-size: 13px; min-height: 38px; color: var(--secondary); }
.trash-action:hover, .danger { color: #ae3934; }
.error-text { margin-top: 14px; font-size: 13px; }
.locations { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--line); }
h4 { font-size: 15px; font-weight: 550; margin-bottom: 10px; }
h4 span { margin-left: 6px; }
.current-label, summary { font-size: 13px; color: var(--muted); }
summary { cursor: pointer; padding: 13px 0; color: var(--accent); }
.location { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 3px 10px; padding: 12px 0; font-size: 14px; }
.location:hover { color: var(--accent); }
.location > svg { grid-area: 1 / 2 / 3 / 3; color: var(--muted); }
.location + .location, .locations div + details { border-top: 1px solid var(--hairline); }
@media (max-width: 760px) {
  .image-dialog { --pad: 18px; width: 100%; height: 100dvh; max-height: 100dvh; border-radius: 0; }
  header { gap: 7px; padding: 9px 10px 9px var(--pad); }
  h2 { font-size: 17px; }
  .primary { padding: 8px 13px; min-height: 37px; }
  .collection { height: calc(100dvh - 63px); }
  .detail { display: block; }
  .canvas { height: clamp(180px, 38dvh, 380px); padding: 12px 12px 57px; }
  .paging { bottom: 7px; }
  .expand { bottom: 9px; }
  .info { height: auto; padding-bottom: 46px; }
  .locations { margin-top: 18px; padding-top: 16px; }
}
@media (max-width: 360px) {
  .image-dialog { --pad: 14px; }
  .copies button { padding-inline: 9px; }
}
</style>
