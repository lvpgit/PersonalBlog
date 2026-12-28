<script setup lang="ts">
import { Eraser } from '@lucide/vue'
import { imageSize, storageSummary, type ImageCache, type LibraryImage } from '~/utils/imageLibrary'

const props = defineProps<{ images: LibraryImage[] }>()
const { send } = useStudio()
const usage = computed(() => storageSummary(props.images))
const cache = ref<ImageCache | null>()
const confirming = ref(false)
const clearing = ref(false)
const message = ref('')
const error = ref('')
let timer: ReturnType<typeof setTimeout>
let revision = 0
const parts = computed(() => [
  { label: '已引用', ...usage.value.referenced },
  { label: '未引用', ...usage.value.unused },
  { label: '回收站', ...usage.value.trash },
  { label: '图片缓存', bytes: cache.value?.bytes, count: cache.value?.files },
])

async function measure() {
  const current = ++revision
  try {
    const result = await $fetch<ImageCache>('/api/admin/images/cache')
    if (current === revision) cache.value = result
  } catch {
    if (current === revision) cache.value = null
  }
}

// 一批缩略图加载完再更新一次，避免为每张预览图单独查询。
function previewLoaded() {
  clearTimeout(timer)
  timer = setTimeout(measure, 300)
}

async function clear() {
  clearing.value = true
  error.value = ''
  revision++
  try {
    const result = await send<ImageCache>('admin/images/cache', undefined, 'DELETE')
    message.value = `已清理 ${result.files} 个缓存文件，释放 ${imageSize(result.bytes)}。需要时会自动重新生成。`
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    confirming.value = clearing.value = false
    await measure()
  }
}

watch(() => props.images, measure, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))
defineExpose({ previewLoaded })
</script>

<template>
  <section class="storage" aria-label="图片存储">
    <div class="total">
      <h2>已用空间 <strong>{{ cache ? imageSize(usage.originals + cache.bytes) : '—' }}</strong></h2>
      <p title="包含回收站里保留的原图">原图 {{ images.length }} 张 · {{ imageSize(usage.originals) }}</p>
    </div>
    <div class="breakdown">
      <div class="meter" aria-hidden="true">
        <span v-for="part in parts" :key="part.label" :style="{ flexGrow: part.bytes || 0 }" />
      </div>
      <ul>
        <li v-for="part in parts" :key="part.label" :title="part.count == null ? undefined : part.label + ' · ' + part.count + ' 个文件'">
          {{ part.label }} <b>{{ part.bytes == null ? '—' : imageSize(part.bytes) }}</b>
        </li>
      </ul>
    </div>
    <button v-if="cache === null" class="clear" type="button" @click="measure">重试统计</button>
    <button v-else class="clear" type="button" :disabled="!cache?.files || clearing" @click="confirming = true">
      <Eraser :size="15" />清理缓存
    </button>
    <ConfirmAction v-if="confirming && cache" action="清理缓存" :name="cache.files + ' 个缓存文件 · ' + imageSize(cache.bytes)"
      :busy="clearing" @cancel="confirming = false" @confirm="clear">
      只清理缩略图和阅读时生成的不同尺寸图片，保留所有原图。下次浏览时会按需重新生成。
    </ConfirmAction>
    <DeskNotice v-model="message" />
    <DeskNotice v-model="error" error />
  </section>
</template>

<style scoped>
.storage {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center;
  gap: clamp(18px, 2.6cqi, 42px); margin-bottom: 17px; padding: 17px 21px;
  border: 1px solid var(--hairline); border-radius: 12px; background: var(--paper);
  font-variant-numeric: tabular-nums; font-size: 12px; color: var(--secondary);
}
h2 { display: flex; align-items: baseline; gap: 9px; font-size: 13px; font-weight: 500; }
strong { color: var(--ink); font-size: 21px; line-height: 1.3; font-weight: 640; letter-spacing: -.02em; }
.total p { margin-top: 4px; color: var(--muted); }
.breakdown { display: grid; gap: 11px; }
.meter { display: flex; height: 7px; overflow: hidden; border-radius: 5px; background: var(--line); }
.meter span, li::before { background: var(--segment); }
:is(.meter span, li):nth-child(1) { --segment: #167589; }
:is(.meter span, li):nth-child(2) { --segment: #77bfb9; }
:is(.meter span, li):nth-child(3) { --segment: #ab96ba; }
:is(.meter span, li):nth-child(4) { --segment: #a3b5c8; }
ul { display: flex; justify-content: space-between; gap: 8px; padding: 0; }
li, .clear { display: flex; align-items: center; gap: 6px; }
li::before { content: ''; display: block; width: 7px; height: 7px; border-radius: 50%; }
b { font-weight: 550; color: var(--ink); }
.clear { justify-self: end; padding: 6px 10px; font-size: 13px; border-radius: 7px; min-height: 34px; border: 1px solid var(--line); background: white; }
.clear:hover:enabled { border-color: var(--accent); color: var(--accent); }
@container collection (max-width: 920px) {
  .storage { grid-template-columns: minmax(0, 1fr) auto; gap: 15px; }
  .breakdown { grid-column: 1 / -1; grid-row: 2; }
}
@container collection (max-width: 620px) {
  .storage { padding: 14px; margin: 6px 0 9px; column-gap: 7px; }
  strong { font-size: 18px; }
  h2, li { gap: 5px; }
  .clear { padding: 6px 8px; font-size: 12px; }
  ul { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; }
  li { flex-wrap: wrap; }
  b { margin-left: auto; }
}
@container collection (max-width: 350px) {
  .storage { padding: 12px 10px; }
  ul { font-size: 11px; gap: 7px; }
  .clear svg { display: none; }
}
</style>
