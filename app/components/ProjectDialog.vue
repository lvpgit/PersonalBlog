<script setup lang="ts">
import { ChevronDown, X } from '@lucide/vue'
import { projectStatuses, splitSkills, type Project } from '~/utils/portfolio'

const props = defineProps<{ project?: Project, inEditor?: boolean }>()
const emit = defineEmits<{ saved: [project: Project], close: [] }>()
const { featured, revision, savePortfolio, saving } = usePortfolio()
const dialog = ref<HTMLDialogElement>()
const nameInput = ref<HTMLInputElement>()
const version = revision.value
const current = !!props.project && props.project.id === featured.value?.id
const highlight = ref(current)
const error = ref('')
const form = reactive({
  name: props.project?.name || '',
  title: props.project?.title || '',
  status: props.project?.status || '开发中',
  stack: props.project?.stack.join('，') || '',
  summary: props.project?.summary || '',
  note: props.project?.note || '',
  repo: props.project?.repo || '',
  demo: props.project?.demo || '',
})

onMounted(() => {
  dialog.value?.showModal()
  nameInput.value?.focus()
})
onBeforeUnmount(() => dialog.value?.close())

async function submit() {
  const project: Project = {
    ...form,
    id: props.project?.id || crypto.randomUUID(),
    name: form.name.trim(),
    stack: splitSkills(form.stack),
    summary: form.summary.trim(),
    note: form.note.trim(),
  }
  error.value = await savePortfolio({ type: 'project', project, featured: highlight.value }, version)
  if (!error.value) {
    emit('saved', project)
    dialog.value?.close()
  } else if (!project.name || error.value.includes('同名')) {
    nameInput.value?.focus()
  }
}
</script>

<template>
  <dialog ref="dialog" aria-labelledby="project-dialog-title" @close="emit('close')">
    <form @submit.prevent="submit">
      <header>
        <h2 id="project-dialog-title">{{ project ? '编辑项目' : '新建项目' }}</h2>
        <button type="button" class="icon-button" aria-label="关闭" @click="dialog?.close()"><X :size="20" /></button>
      </header>
      <div class="fields">
        <p>{{ project ? '修改名称会同步更新关联文章中的项目名。' : '只需填写项目名称，其他信息可以稍后补充。' }}</p>
        <div class="pair">
          <label class="field">项目名称
            <input ref="nameInput" v-model="form.name" maxlength="48" required placeholder="例如 Needle" autocomplete="off">
          </label>
          <label class="field">项目状态
            <select v-model="form.status">
              <option v-for="status in projectStatuses" :key="status">{{ status }}</option>
            </select>
          </label>
        </div>
        <label class="field">副标题
          <input v-model.trim="form.title" maxlength="48" placeholder="例如 中文全文搜索引擎">
        </label>
        <label class="check">
          <input v-model="highlight" type="checkbox" :disabled="current">
          {{ current ? '当前首页代表项目' : '设为首页代表项目' }}
        </label>
        <details :open="!!project">
          <summary>项目介绍与链接 <ChevronDown :size="17" /></summary>
          <div class="details">
            <label class="field">技术栈
              <input v-model="form.stack" maxlength="240" placeholder="用逗号分隔，如 Java，Spring Boot">
            </label>
            <label class="field">项目简介
              <textarea v-model="form.summary" rows="2" maxlength="300" placeholder="这个项目为谁解决了什么问题？" />
            </label>
            <label class="field">我的贡献与进展
              <textarea v-model="form.note" rows="3" maxlength="1500" placeholder="负责的部分、遇到的难点和结果" />
            </label>
            <label class="field">源码链接
              <input v-model.trim="form.repo" type="url" maxlength="500" placeholder="https://github.com/…" />
            </label>
            <label class="field">演示链接
              <input v-model.trim="form.demo" type="url" maxlength="500" placeholder="https://…" />
            </label>
          </div>
        </details>
      </div>
      <footer>
        <p v-if="error" class="error-text" role="alert">{{ error }}</p>
        <div class="buttons">
          <button type="button" class="secondary" @click="dialog?.close()">取消</button>
          <button type="submit" class="primary" :disabled="saving">{{ project ? '保存修改' : inEditor ? '创建并选中' : '创建项目' }}</button>
        </div>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
dialog { width: min(calc(100% - 26px), 544px); max-width: none; border: 0; border-radius: 18px; padding: 0; color: var(--ink); box-shadow: 0 30px 120px #163b751f; }
dialog::backdrop { background: rgb(22 44 83 / 28%); backdrop-filter: blur(5px); }
form { display: flex; flex-direction: column; max-height: min(90dvh, 870px); }
header, .buttons, summary, .check { display: flex; align-items: center; }
header, summary { justify-content: space-between; }
header { padding: 16px 18px 4px 28px; }
h2 { font: 650 25px/1.35 var(--serif); }
.fields, .details { display: grid; gap: 17px; }
.fields { overflow-y: auto; padding: 0 28px 12px; overscroll-behavior: contain; }
.fields p { font-size: 14px; color: var(--muted); }
.pair { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr) 122px; }
.check { gap: 9px; font-size: 14px; cursor: pointer; }
.check input { width: 16px; height: 16px; margin: 0; accent-color: var(--accent); }
summary { font-size: 14px; color: var(--accent); border-top: 1px solid var(--hairline); padding-block: 13px; list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
details[open] svg { transform: rotate(180deg); }
footer { border-top: 1px solid var(--hairline); padding: 16px 28px 20px; }
.error-text { margin-bottom: 10px; }
.buttons { justify-content: flex-end; gap: 12px; }
@media (max-width: 520px) {
  header { padding: 10px 10px 6px 18px; }
  .fields { padding-inline: 18px; gap: 13px; }
  footer { padding: 14px 18px; }
  .pair { gap: 10px; grid-template-columns: minmax(0, 1fr) 104px; }
  .field input, .field select { padding-inline: 8px; }
}
@media (max-width: 360px) { .pair { grid-template-columns: 1fr; } }
</style>
