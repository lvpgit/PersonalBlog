<script setup lang="ts">
import { Images, Upload } from '@lucide/vue'

const props = defineProps<{ label: string, pdf?: boolean, fallback?: string, disabled: boolean }>()
const url = defineModel<string>({ required: true })
const uploading = defineModel<boolean>('uploading', { required: true })
const { uploadFile } = useStudio()
const input = ref<HTMLInputElement>()
const error = ref('')
const notice = ref('')
const busy = ref(false)
const choosing = ref(false)

function choose(image: string) {
  url.value = image
  error.value = notice.value = ''
  choosing.value = false
}

async function upload() {
  const file = input.value?.files?.[0]
  if (!file) return
  input.value!.value = ''
  error.value = notice.value = ''
  uploading.value = busy.value = true
  try {
    const result = await uploadFile(file, props.pdf ? 'resumes' : 'images')
    url.value = result.url
    notice.value = reuseMessage(result)
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    uploading.value = busy.value = false
  }
}
</script>

<template>
  <div class="asset">
    <img v-if="!pdf && (url || fallback)" v-bind="responsiveImage(url || fallback, '68px')" width="68" height="68" :alt="fallback ? '当前站点标志' : '当前' + label">
    <div>
      <div class="buttons">
        <button type="button" class="secondary" :disabled="disabled || uploading" @click="input?.click()">
          <Upload :size="15" />{{ busy ? '上传中…' : '上传' + label }}
        </button>
        <input ref="input" hidden type="file" :aria-label="label" :accept="pdf ? 'application/pdf' : 'image/jpeg,image/png,image/gif'" @change="upload">
        <button v-if="!pdf" type="button" class="text-link" :aria-label="'从图库选择' + label"
          :disabled="disabled || uploading" @click="choosing = true">
          <Images :size="15" />从图库选择
        </button>
        <a v-if="pdf && url" class="text-link" :href="url" download>下载简历</a>
        <button v-if="url" class="text-link" type="button" :disabled="disabled || uploading" @click="url = ''; error = ''; notice = ''">
          {{ fallback ? '恢复默认' : '移除' + label }}
        </button>
      </div>
      <small>{{ pdf ? 'PDF' : 'JPG、PNG 或 GIF' }}，不超过 5 MB。</small>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <small v-else-if="notice" role="status">{{ notice }}</small>
    </div>
    <LazyImageDialog v-if="choosing" :current="url" @select="choose" @close="choosing = false" />
  </div>
</template>

<style scoped>
.asset, .buttons { display: flex; align-items: center; gap: 8px 14px; flex-wrap: wrap; }
img { object-fit: contain; padding: 4px; background: white; border: 1px solid var(--line); border-radius: 12px; }
.secondary { min-height: 36px; padding: 7px 13px; }
.text-link { font-size: 14px; }
small { display: block; color: var(--muted); font-size: 13px; margin-top: 5px; }
</style>
