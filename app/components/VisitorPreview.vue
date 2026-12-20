<script setup lang="ts">
import { ArrowLeft, LockKeyhole, Monitor, Smartphone } from '@lucide/vue'
import type { PreviewPage, VisitorDraft } from '~/utils/visitorPreview'

const props = defineProps<{ draft: VisitorDraft }>()
const emit = defineEmits<{ close: [] }>()
const tabs = { home: '首页', about: '关于我', resume: '网页版简历' } as const
const page = ref<PreviewPage>(props.draft.profile ? 'about' : props.draft.article ? 'article' : 'project')
const mobile = ref(matchMedia('(max-width: 700px)').matches)
const dialog = ref<HTMLDialogElement>()
const stage = ref<HTMLElement>()
const frame = ref<HTMLIFrameElement>()
const area = ref({ width: 0, height: 0 })
const observer = new ResizeObserver(([entry]) => {
  if (entry) area.value = entry.contentRect
})

// 改变真实视口宽度，窄屏查看电脑版时等比缩小整个页面。
const size = computed(() => {
  const { width, height } = area.value
  const viewport = mobile.value ? Math.min(width, 390) : Math.max(width, 1280)
  const scale = Math.min(1, width / viewport)
  return { width: viewport + 'px', height: Math.floor(height / scale) + 'px', transform: `translateX(-50%) scale(${scale})` }
})

function receive(event: MessageEvent) {
  const child = frame.value?.contentWindow
  if (!child || event.source !== child || event.origin !== location.origin) return
  if (event.data === 'preview:ready') {
    const draft = JSON.parse(JSON.stringify(props.draft))
    child.postMessage({ type: 'preview:open', draft, page: page.value }, location.origin)
  }
  if (event.data === 'preview:close') dialog.value?.close()
  if (!props.draft.profile) return
  if (event.data === 'preview:home') page.value = 'home'
  if (event.data === 'preview:about') page.value = 'about'
  if (event.data === 'preview:resume') page.value = 'resume'
}

watch(page, value => frame.value?.contentWindow?.postMessage({ type: 'preview:page', page: value }, location.origin))
onMounted(() => {
  window.addEventListener('message', receive)
  dialog.value!.showModal()
  observer.observe(stage.value!)
})
onBeforeUnmount(() => {
  window.removeEventListener('message', receive)
  observer.disconnect()
  dialog.value?.close()
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="visitor-preview" aria-label="访客预览" @close="emit('close')">
      <header>
        <div class="back-group">
          <button type="button" class="return" autofocus @click="dialog?.close()"><ArrowLeft :size="18" />返回编辑</button>
          <span v-if="!draft.article"><LockKeyhole :size="14" />仅自己可见</span>
        </div>
        <div v-if="draft.profile" class="pages" role="group" aria-label="预览页面">
          <button v-for="(label, key) in tabs" :key="key" type="button" :aria-pressed="page === key" @click="page = key">{{ label }}</button>
        </div>
        <div v-else-if="draft.article" class="detail">文章预览<small>仅自己可见</small></div>
        <div v-else class="detail">项目详情<small v-if="draft.project.hidden">模拟公开后的效果</small></div>
        <div class="devices" role="group" aria-label="预览设备">
          <button type="button" :aria-pressed="!mobile" @click="mobile = false"><Monitor :size="16" />电脑</button>
          <button type="button" :aria-pressed="mobile" @click="mobile = true"><Smartphone :size="16" />手机</button>
        </div>
      </header>
      <p v-if="page === 'resume' && draft.profile?.resume" class="notice">
        保存后访客将下载这份 PDF，修改资料不会更改原文件。<a :href="draft.profile.resume" download>下载原件</a>
      </p>
      <p v-else-if="page === 'resume' && draft.profile && !hasWebResume(draft.profile)" class="notice">
        填写个人简介、技能或经历后，访客才会看到网页版简历。
      </p>
      <div ref="stage" class="stage">
        <iframe v-if="area.width" ref="frame" title="访客页面" src="/admin/preview" :style="size" />
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.visitor-preview {
  width: 100%; height: 100dvh; max-width: none; max-height: none; border: 0; padding: 0;
  background: #eaf0f8; color: var(--ink); overflow: hidden;
}
.visitor-preview[open] { display: flex; flex-direction: column; }
header {
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 clamp(16px, 2.6vw, 42px);
  background: #fff; border-bottom: 1px solid var(--line); font-size: 14px;
}
button, .back-group, .back-group span, .pages, .devices, .detail { display: flex; align-items: center; gap: 7px; }
button { min-height: 40px; white-space: nowrap; }
.back-group span, small { color: var(--muted); border-left: 1px solid var(--line); margin-left: 10px; padding-left: 17px; font-size: 13px; }
.pages { gap: 26px; }
.pages button { position: relative; height: 62px; color: var(--muted); }
.pages [aria-pressed="true"], .pages button:hover { color: var(--accent); }
.pages [aria-pressed="true"]::after { content: ''; position: absolute; bottom: -1px; left: 0; right: 0; height: 2px; background: currentColor; }
.detail { height: 62px; font-size: 16px; }
.devices { justify-self: end; gap: 2px; border-radius: 10px; background: #eff3f9; padding: 3px; }
.devices button { color: var(--muted); min-height: 33px; padding: 0 13px; border-radius: 7px; font-size: 13px; }
.devices [aria-pressed="true"] { color: var(--accent); background: white; box-shadow: 0 1px 4px #12274518; }
.notice { text-align: center; color: var(--secondary); font-size: 13px; padding: 8px 16px; background: #f6f9ff; }
.notice a { color: var(--accent); white-space: nowrap; }
.stage { position: relative; min-height: 0; flex: 1; margin: clamp(12px, 1.5vw, 24px); }
iframe { position: absolute; top: 0; left: 50%; border: none; border-radius: 10px; box-shadow: 0 0 0 1px #20395d12, 0 8px 26px #39588410; background: var(--paper); transform-origin: top center; }
@media (max-width: 850px) { .back-group span { display: none; } }
@media (max-width: 660px) {
  header { grid-template-columns: 1fr auto; padding-top: 8px; }
  .pages, .detail { grid-column: 1 / -1; grid-row: 2; justify-self: center; }
  .pages button, .detail { height: 46px; }
  .devices button { padding-inline: 10px; }
  .stage { margin: 9px; }
}
@media (max-width: 410px) {
  .stage { margin: 0; }
  iframe { border-radius: 0; }
}
</style>
