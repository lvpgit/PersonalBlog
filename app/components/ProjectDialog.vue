<script setup lang="ts">
import { ChevronDown, Eye, Globe, LockKeyhole, X } from '@lucide/vue'
import type { ArticleLink } from '~/utils/notebook'
import { projectStatuses, splitSkills, type Project } from '~/utils/portfolio'

const props = defineProps<{ project?: Project, inEditor?: boolean }>()
const emit = defineEmits<{ saved: [project: Project], close: [] }>()
const { featured, revision, savePortfolio, saving } = usePortfolio()
const dialog = ref<HTMLDialogElement>()
const references = ref<{ loading: boolean }>()
const nameInput = ref<HTMLInputElement>()
const version = revision.value
const current = !!props.project && props.project.id === featured.value?.id
const highlight = ref(current)
const error = ref('')
const uploading = ref(false)
const preview = ref(false)
const form = reactive({
  name: '', title: '', status: '开发中' as Project['status'], summary: '', note: '', repo: '', demo: '',
  period: '', role: '', cover: '', diagram: '', architecture: '', challenge: '', outcome: '',
  snippet: '', searchDemo: false, hidden: true,
  ...props.project,
  leadArticleId: props.project?.leadArticleId ?? '',
  metrics: props.project?.metrics?.map(item => ({ ...item })) ?? [],
  stack: props.project?.stack.join('，') || '',
})

const { data: records, status, refresh } = useAsyncData('studio-project-records', async (_, { signal }) => {
  if (!props.project) return []
  return $fetch<ArticleLink[]>('/api/admin/projects/' + props.project.id + '/records', { signal })
}, { immediate: !!props.project, getCachedData: () => undefined })
const leadRemoved = ref(false)
watch(records, list => {
  if (list && form.leadArticleId && !list.some(article => article.id === form.leadArticleId)) {
    form.leadArticleId = ''
    leadRemoved.value = true
  }
})

const submitLabel = computed(() => {
  if (!props.project) return !form.hidden ? '创建并公开' : props.inEditor ? '创建并选中' : '创建项目'
  if (form.hidden !== props.project.hidden) return form.hidden ? '保存并隐藏' : '保存并公开'
  return '保存修改'
})

onMounted(() => {
  dialog.value?.showModal()
  nameInput.value?.focus()
})
onBeforeUnmount(() => dialog.value?.close())

const draft = computed<Project>(() => ({
  ...form,
  id: props.project?.id || '',
  name: form.name.trim(),
  stack: splitSkills(form.stack),
  summary: form.summary.trim(),
  note: form.note.trim(),
}))

async function submit() {
  const project = { ...draft.value, id: draft.value.id || crypto.randomUUID() }
  error.value = await savePortfolio({
    type: 'project', project, featured: highlight.value && !project.hidden,
    publishedCount: props.project?.hidden !== project.hidden ? records.value?.length : undefined,
  }, version)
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
        <p v-if="project">修改名称会同步更新关联文章中的项目名。</p>
        <p v-else-if="inEditor">创建后自动选中项目，文章不会随之发布。</p>
        <p v-else>只需填写名称，其他信息可稍后补充。</p>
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
        <div class="visibility">
          <div class="options" role="radiogroup" aria-label="可见范围" aria-describedby="visibility-hint">
            <label>
              <input v-model="form.hidden" type="radio" name="visibility" :value="true">
              <LockKeyhole :size="15" />仅自己可见
            </label>
            <label>
              <input v-model="form.hidden" type="radio" name="visibility" :value="false">
              <Globe :size="15" />公开
            </label>
          </div>
          <label v-if="!form.hidden && featured" class="check">
            <input v-model="highlight" type="checkbox" :disabled="current">
            {{ current ? '当前首页代表项目' : '设为首页代表项目' }}
          </label>
          <p id="visibility-hint" role="status">
            <template v-if="project && status !== 'success'">加载关联文章后可确认可见范围。</template>
            <ProjectVisibility v-else :project="project" :hidden="form.hidden" :published-count="records?.length" :highlight="highlight" />
          </p>
          <LinkImpact v-if="project && !project.hidden && form.hidden" ref="references" :path="'/projects/' + project.id" hide />
        </div>
        <p v-if="project && status === 'error'" class="error-text" role="alert">
          无法加载项目文章。<button type="button" class="text-link" @click="refresh()">重试</button>
        </p>
        <label v-else-if="project" class="field">代表文章
          <select v-model="form.leadArticleId" aria-label="代表文章" :disabled="!records?.length" @change="leadRemoved = false">
            <option value="">{{ status === 'pending' ? '正在加载…' : records?.length ? '不指定代表文章' : '项目还没有已发布的文章' }}</option>
            <option v-for="article in records" :key="article.id" :value="article.id">{{ article.title }}</option>
          </select>
          <small v-if="leadRemoved" role="status">原代表文章已不在本项目的发布记录中，已取消选择。</small>
          <small v-else-if="records?.length">从本项目已发布的文章中选一篇，在项目页重点展示。</small>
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
        <details>
          <summary>项目详情与图片 <ChevronDown :size="17" /></summary>
          <div class="details">
            <p>可以只填写有用的部分。项目公开时，保存的图片和代码会对访客可见。</p>
            <label v-if="project?.id === 'needle'" class="check">
              <input v-model="form.searchDemo" type="checkbox">启用内置检索演示
            </label>
            <p v-if="form.searchDemo">此项目会标记为示例。架构、技术难点和代码留空时，展示 Needle 示例内容。</p>
            <div class="pair">
              <label class="field">项目周期
                <input v-model.trim="form.period" maxlength="40" placeholder="2026.11 — 至今">
              </label>
              <label class="field">个人职责
                <input v-model.trim="form.role" maxlength="48" placeholder="独立开发">
              </label>
            </div>
            <AssetField v-model="form.cover" v-model:uploading="uploading" label="项目封面" :disabled="saving" />
            <label class="field">系统架构
              <textarea v-model.trim="form.architecture" rows="3" maxlength="3000" placeholder="系统如何组成？一次请求会经过哪些环节？" />
            </label>
            <AssetField v-model="form.diagram" v-model:uploading="uploading" label="架构图" :disabled="saving" />
            <label class="field">技术难点
              <textarea v-model.trim="form.challenge" rows="4" maxlength="3000" placeholder="你遇到了什么问题，又是怎么解决的？" />
            </label>
            <label class="field">项目成果
              <textarea v-model.trim="form.outcome" rows="3" maxlength="3000" placeholder="可以写实际效果和验证方法。" />
            </label>
            <ProjectMetricsEditor v-model="form.metrics" />
            <label class="field">代码片段
              <textarea v-model="form.snippet" rows="5" maxlength="6000" placeholder="粘贴可公开的代码，保留原有缩进。" spellcheck="false" />
            </label>
          </div>
        </details>
      </div>
      <footer>
        <p v-if="error" class="error-text" role="alert">{{ error }}</p>
        <div class="buttons">
          <button type="button" class="preview" :disabled="saving || uploading" aria-label="预览项目" @click="preview = true"><Eye :size="16" />预览</button>
          <button type="button" class="secondary" @click="dialog?.close()">取消</button>
          <button type="submit" class="primary" :disabled="saving || uploading || references?.loading || (!!project && status !== 'success')">{{ submitLabel }}</button>
        </div>
      </footer>
    </form>
  </dialog>
  <LazyVisitorPreview v-if="preview" :draft="{ project: { ...draft, name: draft.name || '未命名项目' } }" @close="preview = false" />
</template>

<style scoped>
dialog { width: min(calc(100% - 26px), 600px); max-width: none; border: 0; border-radius: 14px; padding: 0; color: var(--ink); box-shadow: 0 24px 90px #19366730; }
dialog::backdrop { background: rgb(22 44 83 / 28%); backdrop-filter: blur(5px); }
form { display: flex; flex-direction: column; max-height: min(90dvh, 870px); }
header, .buttons, summary, .check { display: flex; align-items: center; }
header, summary { justify-content: space-between; }
header { padding: 12px 18px 10px 28px; border-bottom: 1px solid var(--line); }
h2 { font-size: 18px; font-weight: 600; }
.fields, .details { display: grid; grid-template-columns: minmax(0, 1fr); gap: 17px; }
.fields { overflow-y: auto; padding: 18px 28px 12px; overscroll-behavior: contain; }
.fields p { font-size: 14px; color: var(--muted); }
.field small { color: var(--muted); font-size: 13px; }
.pair { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr) 122px; }
.check { gap: 9px; font-size: 14px; cursor: pointer; }
.visibility { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 10px 18px; }
.visibility p { grid-column: 1 / -1; font-size: 13px; }
.options { display: flex; background: var(--paper); padding: 3px; border-radius: 10px; }
.options input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.options label { position: relative; display: flex; align-items: center; justify-content: center; gap: 6px; flex: auto; padding: 7px 12px; border-radius: 7px; color: var(--secondary); font-size: 14px; cursor: pointer; }
.options label:has(:checked) { background: white; color: var(--accent); font-weight: 550; box-shadow: 0 1px 4px #14306420; }
.options label:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 1px; }
.check input { width: 16px; height: 16px; margin: 0; accent-color: var(--accent); }
summary { width: 100%; font-size: 14px; color: var(--accent); border-top: 1px solid var(--hairline); padding-block: 13px; list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
details[open] summary svg { transform: rotate(180deg); }
footer { border-top: 1px solid var(--hairline); padding: 16px 28px 20px; }
.error-text { margin-bottom: 10px; }
.buttons { justify-content: flex-end; gap: 12px; }
.preview { display: flex; align-items: center; gap: 7px; color: var(--accent); font-size: 14px; margin-right: auto; min-height: 42px; }
@media (max-width: 520px) {
  header { padding: 10px 10px 6px 18px; }
  h2 { font-size: 17px; }
  .fields { padding: 14px 18px 10px; gap: 13px; }
  .visibility { grid-template-columns: minmax(0, 1fr); }
  footer { padding: 14px 18px; }
  .buttons { gap: 8px; }
  .buttons :is(.secondary, .primary) { padding-inline: 12px; }
  .pair { gap: 10px; grid-template-columns: minmax(0, 1fr) 104px; }
  .field input, .field select { padding-inline: 8px; }
}
@media (max-width: 360px) { .pair { grid-template-columns: 1fr; } }
</style>
