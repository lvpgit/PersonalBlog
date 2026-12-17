<script setup lang="ts">
import { Check, CircleDashed, Globe, Images, LockKeyhole, RefreshCw, Search, Upload } from '@lucide/vue'
import { imageMatches, imageName, imageSize, imageStatus, usageCount, type LibraryImage } from '~/utils/imageLibrary'

defineProps<{ picking?: boolean, current?: string }>()
const emit = defineEmits<{ select: [image: LibraryImage] }>()
const { uploadFile } = useStudio()
const files = shallowRef<LibraryImage[]>([])
const input = ref<HTMLInputElement>()
const loading = ref(true)
const sending = ref(false)
const error = ref('')
const message = ref('')
const icons = { 公开引用: Globe, 仅私有引用: LockKeyhole, 未引用: CircleDashed }
const filter = ref<keyof typeof icons | '全部'>('全部')
const search = ref('')
const limit = ref(16)
const tabs = computed(() => {
  const groups = { 全部: files.value.length, 公开引用: 0, 仅私有引用: 0, 未引用: 0 }
  for (const image of files.value) groups[imageStatus(image)]++
  return groups
})
const filtered = computed(() => files.value.filter(image =>
  (filter.value === '全部' || imageStatus(image) === filter.value) && imageMatches(image, search.value)))
const total = computed(() => imageSize(files.value.reduce((sum, item) => sum + item.bytes, 0)))
watch([filter, search], () => { limit.value = 16 })

function reset() {
  search.value = ''
  filter.value = '全部'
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
  <div class="gallery" :class="{ picking }">
    <DeskHeading v-if="!picking" title="图片库">
      <template #caption>共 {{ files.length }} 张 · {{ total }} · 按上传时间排列</template>
      <button type="button" class="primary" :disabled="sending || loading" @click="input?.click()">
        <Upload :size="17" />{{ sending ? '上传中…' : '上传图片' }}
      </button>
    </DeskHeading>
    <input ref="input" hidden type="file" aria-label="上传到图片库" accept="image/jpeg,image/png,image/gif" @change="upload">
    <div class="tools">
      <div class="tabs" role="group" aria-label="按图片引用筛选">
        <button v-for="(count, name) in tabs" :key="name" type="button" :aria-pressed="filter === name" @click="filter = name">
          {{ name }}<span>{{ count }}</span>
        </button>
      </div>
      <div class="actions">
        <label class="search"><Search :size="16" />
          <input v-model="search" type="search" placeholder="文件名、文章或项目" aria-label="搜索图片">
        </label>
        <button class="icon-button" type="button" title="刷新图片库" aria-label="刷新图片库" :disabled="loading || sending" @click="load">
          <RefreshCw :size="16" />
        </button>
      </div>
    </div>
    <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    <p v-else-if="message" class="success" role="status"><Check :size="16" />{{ message }}</p>
    <p v-if="loading && !files.length" class="empty" role="status">正在读取图片…</p>
    <div v-else-if="!filtered.length" class="empty">
      <Images :size="38" :stroke-width="1.3" />
      <template v-if="error && !files.length"><button class="secondary" type="button" @click="load">重新加载</button></template>
      <template v-else-if="!files.length">
        <h2>还没有图片</h2>
        <p>上传 JPG、PNG 或 GIF，单张不超过 5 MB。未引用的图片仅自己可见。</p>
        <button v-if="picking" type="button" class="secondary" :disabled="sending" @click="input?.click()">上传图片</button>
      </template>
      <template v-else>
        <h2>没有匹配的图片</h2>
        <button type="button" class="secondary" @click="reset">清除筛选</button>
      </template>
    </div>
    <div v-else class="grid">
      <button v-for="image in filtered.slice(0, limit)" :key="image.url" class="tile" type="button"
        :title="imageName(image)" @click="emit('select', image)">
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
  </div>
</template>

<style scoped>
.gallery { container-type: inline-size; }
.tools, .tabs button, .actions, .search, .meta, .current, .success { display: flex; align-items: center; }
.tools { gap: 10px 20px; flex-wrap: wrap; justify-content: space-between; margin-bottom: 22px; }
.tabs { gap: 25px; }
.tabs button { gap: 6px; padding: 9px 0; }
.tabs span { font: 13px var(--mono); opacity: .85; }
.tabs [aria-pressed=true] { font-weight: 600; }
.actions { gap: 6px; }
.search { flex: 1; gap: 8px; background: #ffffffbf; height: 39px; border-radius: 9px; border: 1px solid var(--line); padding: 0 12px; color: var(--muted); }
.search:focus-within { border-color: var(--accent); color: var(--accent); }
.search input { padding: 0; font-size: 14px; color: var(--ink); border: none; background: transparent; outline: 0; width: 178px; min-width: 0; }
.icon-button { width: 38px; height: 38px; color: var(--secondary); }
.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 27px 21px; }
.picking .grid { gap: 21px 16px; }
.tile { min-width: 0; border-radius: 9px; text-align: left; }
.preview { position: relative; display: grid; place-items: center; width: 100%; aspect-ratio: 1.58; overflow: hidden; background: #eaf0f9; border-radius: 11px; }
.preview::after { position: absolute; content: ''; inset: 0; border: 1px solid #24477b18; border-radius: inherit; }
.preview img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.tile:hover .preview::after, .tile:focus-visible .preview::after { border-color: var(--accent); }
.current { position: absolute; top: 9px; right: 9px; background: white; color: var(--accent); border-radius: 6px; padding: 3px 8px; gap: 4px; font-size: 12px; }
strong { font-weight: 550; font-size: 15px; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin: 10px 2px 3px; }
.meta { flex-wrap: wrap; gap: 5px; font-size: 13px; color: var(--muted); margin: 0 2px; }
.size { margin-left: auto; font-variant-numeric: tabular-nums; }
.public { color: #237268; }
.more { margin: 30px auto 0; display: flex; }
.empty { display: grid; justify-items: center; }
.empty svg { color: #7290bc; margin-bottom: 16px; }
.empty h2 { font-family: var(--serif); }
.empty p, .success, .error-text { font-size: 14px; }
.success, .error-text { margin: 0 0 20px; gap: 6px; }
.success { color: #166754; }
@container (max-width: 880px) {
  .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container (max-width: 734px) {
  .tools { margin-bottom: 16px; }
  .tabs { justify-content: space-between; gap: 8px; width: 100%; }
  .tabs button { font-size: 14px; gap: 4px; }
  .actions { width: 100%; }
  .search input { flex: 1; width: 0; }
}
@container (max-width: 650px) {
  .grid, .picking .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 13px; }
  strong { font-size: 14px; margin-top: 7px; }
  .meta { font-size: 12px; gap: 4px; }
}
@container (max-width: 447px) {
  .size { display: none; }
  .tabs button { font-size: 13px; }
  .tabs span { font-size: 12px; }
}
@container (max-width: 340px) {
  .tabs span { display: none; }
}
</style>
