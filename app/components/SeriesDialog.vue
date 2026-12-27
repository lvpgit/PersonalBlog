<script setup lang="ts">
import type { ManagedSeries } from '~/utils/notebook'

const props = defineProps<{ item?: ManagedSeries }>()
const emit = defineEmits<{ close: [], saved: [item: ManagedSeries] }>()
const { send } = useStudio()
const { $notify } = useNuxtApp()
const name = ref(props.item?.name ?? '')
const summary = ref(props.item?.summary ?? '')
const busy = ref(false)
const error = ref('')
const dirty = computed(() => name.value !== (props.item?.name ?? '') || summary.value !== (props.item?.summary ?? ''))
const locked = useUnsavedChanges(dirty)

async function save() {
  if (!name.value.trim() || busy.value) return
  busy.value = true
  try {
    const item = await send<ManagedSeries>('admin/series', {
      id: props.item?.id, revision: props.item?.revision, name: name.value.trim(), summary: summary.value.trim(),
    })
    await refreshNuxtData('studio-series')
    $notify('series')
    emit('saved', item)
  } catch (e) {
    error.value = saveMessage(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <ShowcaseDialog v-if="!locked" class="desk-dialog" :title="item ? '编辑专栏' : '新建专栏'" :busy="busy" @close="emit('close')">
    <form @submit.prevent="save">
      <label class="field">专栏名称
        <input v-model="name" required maxlength="64" autofocus placeholder="例如，Spring Boot 实战" :disabled="busy">
      </label>
      <label class="field">专栏简介（选填）
        <textarea v-model="summary" rows="4" maxlength="300" placeholder="这个专栏适合谁读？会讲到哪些内容？" :disabled="busy"></textarea>
      </label>
      <p>专栏收录第一篇公开文章后，访客就能看到名称、简介和目录。</p>
      <p v-if="error" role="alert" class="error-text">{{ error }}</p>
      <footer>
        <button type="button" class="secondary" :disabled="busy" @click="emit('close')">取消</button>
        <button class="primary" :disabled="!name.trim() || !dirty || busy">{{ item ? '保存修改' : '创建专栏' }}</button>
      </footer>
    </form>
  </ShowcaseDialog>
</template>

<style scoped>
form { display: grid; gap: 18px; }
p:not(.error-text) { color: var(--muted); font-size: 13px; }
footer { display: flex; gap: 10px; justify-content: flex-end; }
</style>
