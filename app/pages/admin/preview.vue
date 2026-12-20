<script setup lang="ts">
import PublicLayout from '~/layouts/default.vue'
import HomePage from '~/pages/index.vue'
import AboutPage from '~/pages/about.vue'
import type { ArticleLink } from '~/utils/notebook'
import { previewProfile, type PreviewPage, type VisitorDraft } from '~/utils/visitorPreview'

definePageMeta({ layout: false, middleware: 'author' })
useHead({ title: '访客预览' })

const standalone = window.parent === window
const draft = shallowRef<VisitorDraft>()
const page = ref<PreviewPage>('about')
const showResume = ref(false)
const records = shallowRef<ArticleLink[]>([])
const error = ref('')
const notice = ref(false)
let timer: number
provide(previewProfile, computed(() => draft.value?.profile))
provide(previewResume, () => tellEditor('resume'))
const path = computed(() => page.value === 'home' ? '/' : page.value === 'project' ? '/projects' : '/about')

function tellEditor(action: string) {
  window.parent.postMessage('preview:' + action, location.origin)
}

async function receive(event: MessageEvent) {
  if (event.source !== window.parent || event.origin !== location.origin) return
  const data = event.data
  if (data?.type === 'preview:open') {
    const snapshot: VisitorDraft = data.draft
    if (snapshot.project?.id) {
      try {
        records.value = await $fetch<ArticleLink[]>('/api/admin/projects/' + encodeURIComponent(snapshot.project.id) + '/records')
      } catch {
        error.value = '开发记录加载失败，请返回编辑后重试。'
        return
      }
    }
    draft.value = snapshot
  } else if (data?.type !== 'preview:page') return
  notice.value = false
  showResume.value = data.page === 'resume'
  if (!showResume.value && page.value !== data.page) {
    page.value = data.page
    window.scrollTo(0, 0)
  }
}

function navigate(event: MouseEvent) {
  const link = (event.target as Element).closest('a')
  if (!link || link.hasAttribute('download')) return
  event.preventDefault()
  event.stopPropagation()
  const href = link.getAttribute('href') || ''
  if (href.startsWith('#')) return document.getElementById(href.slice(1))?.scrollIntoView()
  if (draft.value?.profile && (href === '/' || href === '/about')) return tellEditor(href === '/' ? 'home' : 'about')
  notice.value = true
  clearTimeout(timer)
  timer = window.setTimeout(() => { notice.value = false }, 2300)
}

function keydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || document.querySelector('dialog[open], :popover-open, #main-nav.expanded')) return
  event.preventDefault()
  tellEditor('close')
}

onMounted(() => {
  if (standalone) return
  window.addEventListener('message', receive)
  window.addEventListener('keydown', keydown, true)
  tellEditor('ready')
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('message', receive)
  window.removeEventListener('keydown', keydown, true)
})
</script>

<template>
  <div v-if="standalone" class="empty">
    请从<NuxtLink class="text-link" to="/admin/profile">个人资料</NuxtLink>或<NuxtLink class="text-link" to="/admin/projects">项目管理</NuxtLink>打开预览。
  </div>
  <div v-else-if="draft" @click.capture="navigate" @auxclick.capture="navigate">
    <PublicLayout :preview-path="path">
      <ProjectDetails v-if="draft.project" :project="draft.project" :records="records" />
      <Suspense v-else>
        <HomePage v-if="page === 'home'" />
        <AboutPage v-else />
      </Suspense>
      <ResumeDialog v-if="showResume" @close="tellEditor(page)" />
    </PublicLayout>
    <p v-if="notice" role="status" class="notice">预览时不会打开其他链接</p>
  </div>
  <p v-else class="empty" role="status">{{ error || '正在加载预览…' }}</p>
</template>

<style scoped>
.notice {
  position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); border-radius: 10px;
  padding: 10px 18px; color: var(--paper); background: var(--ink); font-size: 14px; white-space: nowrap;
}
</style>
