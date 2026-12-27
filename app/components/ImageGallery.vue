<script setup lang="ts">
import { Check, ArrowDownWideNarrow, ChevronDown, CircleDashed, Globe, ListFilter, LockKeyhole, RefreshCw, Upload } from '@lucide/vue'
import {
  imageMatches, imageName, imageScopeMatches, imageScopes, imageSize, imageStatus, usageCount,
  type GallerySelection, type ImageScope, type LibraryImage,
} from '~/utils/imageLibrary'

defineProps<{ picking?: boolean, current?: string }>()
const emit = defineEmits<{ select: [selection: GallerySelection] }>()
const { uploadFile } = useStudio()
const files = shallowRef<LibraryImage[]>([])
const input = ref<HTMLInputElement>()
const loading = ref(true)
const sending = ref(false)
const error = ref('')
const message = ref('')
const icons = { 公开引用: Globe, 仅私有引用: LockKeyhole, 未引用: CircleDashed }
const scope = ref<ImageScope>('全部用途')
const order = ref('最近上传')
const limit = ref(16)
const candidates = computed(() => files.value.filter(image => imageScopeMatches(image, scope.value)))
const { search, filter, tabs, filtered } = useDeskFilter(candidates, Object.keys(icons), imageStatus, imageMatches)
const sorted = computed(() => {
  switch (order.value) {
    case '最早上传': return filtered.value.toReversed()
    case '文件最大': return filtered.value.toSorted((a, b) => b.bytes - a.bytes)
    case '引用最多': return filtered.value.toSorted((a, b) => b.usages.length - a.usages.length)
    default: return filtered.value
  }
})
const total = computed(() => imageSize(files.value.reduce((sum, item) => sum + item.bytes, 0)))
watch([filter, search, scope, order], () => { limit.value = 16 })

function reset() {
  search.value = ''
  filter.value = '全部'
  scope.value = '全部用途'
  order.value = '最近上传'
  limit.value = 16
}

async function load() {
  loading.value = true
  message.value = error.value = ''
  try {
    files.value = await $fetch<LibraryImage[]>('/api/admin/images')
  } catch {
    error.value = '图片库加载失败，请检查登录状态后重试。'
  } finally {
    loading.value = false
  }
}

async function upload() {
  const file = input.value?.files?.[0]
  if (!file) return
  input.value!.value = ''
  sending.value = true
  message.value = error.value = ''
  try {
    await uploadFile(file)
    reset()
    await load()
    if (!error.value) message.value = '图片已上传，当前仅自己可见。'
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    sending.value = false
  }
}

onMounted(load)
</script>

<template>
  <DeskCollection v-model="search" v-model:filter="filter" class="gallery" title="图片库" kind="图片"
    placeholder="搜索文件名、文章或项目" :counts="tabs" :picking="picking" :refined="scope !== '全部用途'"
    @reset="scope = '全部用途'">
    <template #actions>
      <button type="button" class="primary" :disabled="sending || loading" @click="input?.click()">
        <Upload :size="17" />{{ sending ? '上传中…' : '上传图片' }}
      </button>
    </template>
    <template #tools>
      <span v-if="!picking && files.length" class="storage">共 {{ files.length }} 张 · {{ total }}</span>
      <div class="controls">
        <label :class="{ active: scope !== '全部用途' }">
          <ListFilter :size="16" />{{ scope }}<ChevronDown :size="14" />
          <select v-model="scope" aria-label="按图片用途筛选"><option v-for="name in imageScopes" :key="name">{{ name }}</option></select>
        </label>
        <label :class="{ active: order !== '最近上传' }">
          <ArrowDownWideNarrow :size="16" />{{ order }}<ChevronDown :size="14" />
          <select v-model="order" aria-label="图片排序">
            <option>最近上传</option><option>最早上传</option><option>文件最大</option><option>引用最多</option>
          </select>
        </label>
        <button class="icon-button" type="button" title="刷新图片库" aria-label="刷新图片库" :disabled="loading || sending" @click="load">
          <RefreshCw :size="16" />
        </button>
      </div>
    </template>
    <template #notice>
      <input ref="input" hidden type="file" aria-label="上传到图片库" accept="image/jpeg,image/png,image/gif" @change="upload">
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <p v-else-if="message" class="success" role="status"><Check :size="16" />{{ message }}</p>
    </template>
    <p v-if="loading && !files.length" class="empty" role="status">正在读取图片…</p>
    <div v-else-if="!files.length" class="empty">
      <button v-if="error" class="secondary" type="button" @click="load">重新加载</button>
      <template v-else>
        <h2>还没有图片</h2>
        <p>上传 JPG、PNG 或 GIF，单张不超过 5 MB。未引用的图片仅自己可见。</p>
        <button v-if="picking" type="button" class="secondary" :disabled="sending" @click="input?.click()">上传图片</button>
      </template>
    </div>
    <div v-else class="grid">
      <button v-for="(image, index) in sorted.slice(0, limit)" :key="image.url" class="tile" type="button"
        :title="imageName(image)" @click="emit('select', { items: sorted, index })">
        <span class="preview">
          <img :src="image.url.replace('/api/media/', '/api/admin/images/') + '/thumbnail'" loading="lazy" alt="">
          <span v-if="current === image.url" class="current"><Check :size="14" />正在使用</span>
        </span>
        <strong>{{ imageName(image) }}</strong>
        <span class="meta">
          <component :is="icons[imageStatus(image)]" :size="14" :class="{ public: imageStatus(image) === '公开引用' }" />
          {{ usageCount(image) }}
          <span class="size">{{ imageSize(image.bytes) }}</span>
        </span>
      </button>
    </div>
    <button v-if="filtered.length > limit" type="button" class="more secondary" @click="limit += 16">
      加载更多 · 还有 {{ filtered.length - limit }} 张
    </button>
  </DeskCollection>
</template>

<style scoped>
.controls, .controls label, .meta, .current, .success { display: flex; align-items: center; }
.controls { gap: 6px; color: var(--secondary); }
.controls label { position: relative; gap: 6px; min-height: 36px; border-radius: 7px; padding: 0 8px; white-space: nowrap; }
.controls label:hover, .controls .active { background: var(--paper); color: var(--accent); }
.controls label:focus-within { outline: 2px solid var(--accent); }
.controls select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.icon-button { width: 36px; height: 36px; }
.storage { font-size: 12px; }
.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px 18px; }
.picking .grid { gap: 21px 16px; }
.tile { min-width: 0; border-radius: 9px; text-align: left; }
.preview { position: relative; display: grid; place-items: center; width: 100%; aspect-ratio: 1.58; overflow: hidden; background: var(--paper); border-radius: 9px; }
.preview::after { position: absolute; content: ''; inset: 0; border: 1px solid #14374a18; border-radius: inherit; }
.preview img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.tile:hover .preview::after, .tile:focus-visible .preview::after { border-color: var(--accent); }
.current { position: absolute; top: 9px; right: 9px; background: white; color: var(--accent); border-radius: 6px; padding: 3px 8px; gap: 4px; font-size: 12px; }
strong { font-weight: 550; font-size: 14px; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin: 10px 2px 3px; }
.meta { flex-wrap: wrap; gap: 5px; font-size: 12px; color: var(--muted); margin: 0 2px; }
.size { margin-left: auto; font-variant-numeric: tabular-nums; }
.public { color: #237268; }
.more { margin: 30px auto 0; display: flex; }
.success, .error-text { margin: 0 0 20px; gap: 6px; font-size: 14px; }
.success { color: #166754; }
@container collection (max-width: 1010px) {
  .storage { display: none; }
}
@container collection (max-width: 930px) {
  .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container collection (max-width: 650px) {
  .controls { flex: 1; }
  .controls label:first-child { margin-left: -6px; }
  .controls label { padding: 0 5px; min-height: 38px; gap: 4px; }
  .icon-button { margin-left: auto; }
  .grid, .picking .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 13px; }
  strong { margin-top: 7px; }
  .meta { gap: 4px; }
}
@container collection (max-width: 447px) {
  .size { display: none; }
}
</style>
