<script setup lang="ts">
import { ArrowUpRight, ChevronDown, ChevronUp, Eye, EyeOff, GripVertical, PenLine, Plus, SquarePen, Star, Trash2 } from '@lucide/vue'
import type { PortfolioChange, Project } from '~/utils/portfolio'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '项目管理' })
const { managed: projects, featured, revision, savePortfolio, saving } = usePortfolio()
interface Counts { id: string, total: number, published: number }
const { data: counts, refresh, error } = await useStudioList<Counts[]>('projects/counts', [])
if (error.value) throw error.value
const route = useRoute()
const editing = ref(projects.value.find(p => p.id === route.query.edit))
const opened = ref(!!editing.value)
const message = ref('')
const failed = ref(false)
const pending = ref<{ project: Project, remove: boolean, version: number }>()
const dragging = ref<number>()
const target = ref<number>()
const action = computed(() => pending.value?.remove ? '删除项目' : pending.value?.project.hidden ? '公开项目' : '隐藏项目')

const totals = computed(() => new Map(counts.value.map(row => [row.id, row])))
const records = (id: string) => totals.value.get(id)?.total ?? 0
const publishedCount = (id: string) => totals.value.get(id)?.published ?? 0

function open(project?: Project) {
  editing.value = project
  message.value = ''
  opened.value = true
}

function closeProject() {
  opened.value = false
  if (route.query.edit) navigateTo(route.path, { replace: true })
}

function notify(text: string, error = '') {
  failed.value = !!error
  message.value = error || text
}

async function save(change: PortfolioChange, result: string, version = revision.value) {
  message.value = ''
  const error = await savePortfolio(change, version)
  if (change.type === 'delete' && !error) await refresh()
  notify(result, error)
}

async function confirm() {
  const { project, remove, version } = pending.value!
  if (remove) {
    await save({ type: 'delete', id: project.id }, '项目已删除，关联文章已保留。', version)
  } else {
    await save({
      type: 'project', project: { ...project, hidden: !project.hidden },
      featured: false, publishedCount: publishedCount(project.id),
    }, project.hidden ? '项目已公开。' : '已隐藏项目和关联文章。', version)
  }
  pending.value = undefined
}

function startDrag(event: DragEvent, index: number) {
  dragging.value = index
  event.dataTransfer!.effectAllowed = 'move'
  event.dataTransfer!.setData('text/plain', projects.value[index]!.id)
}

function endDrag() {
  dragging.value = target.value = undefined
}

function move(from: number | undefined, to: number) {
  endDrag()
  if (from === undefined || from === to || saving.value) return
  const ids = projects.value.map(p => p.id)
  const [id] = ids.splice(from, 1)
  ids.splice(to, 0, id!)
  save({ type: 'order', ids }, '项目顺序已更新。')
}
</script>

<template>
  <div class="desk">
    <DeskHeading title="项目管理">
      <template #caption>
        <span class="drag-tip">拖动手柄或</span>用箭头排序，代表项目展示在首页。
      </template>
      <button class="primary" @click="open()"><Plus :size="18" />新建项目</button>
    </DeskHeading>

    <div class="sheets">
      <article v-for="(project, index) in projects" :key="project.id"
        :class="{ hidden: project.hidden, moving: dragging === index,
          before: dragging !== undefined && target === index && dragging > index,
          after: dragging !== undefined && target === index && dragging < index }"
        @dragover.prevent="target = index" @drop.prevent="move(dragging, index)">
        <div class="reorder">
          <span :draggable="!saving" title="拖动排序" class="grip" @dragstart="startDrag($event, index)" @dragend="endDrag">
            <GripVertical :size="19" />
          </span>
          <button :disabled="saving || index === 0" :aria-label="'上移 ' + project.name" title="上移" @click="move(index, index - 1)"><ChevronUp :size="17" /></button>
          <button :disabled="saving || index === projects.length - 1" :aria-label="'下移 ' + project.name" title="下移" @click="move(index, index + 1)"><ChevronDown :size="17" /></button>
        </div>
        <div class="details">
          <img v-if="project.cover" :src="project.cover" loading="lazy" alt="">
          <div>
            <h2>
              <template v-if="project.hidden">{{ project.name }}</template>
              <NuxtLink v-else :to="'/projects/' + project.id">{{ project.name }} <ArrowUpRight :size="15" /></NuxtLink>
              <span v-if="project.hidden" class="private"><EyeOff :size="14" />已隐藏</span>
              <span v-else-if="project.id === featured?.id"><Star :size="13" fill="currentColor" />代表项目</span>
            </h2>
            <p>{{ [project.title, project.status, records(project.id) + ' 篇记录'].filter(Boolean).join(' · ') }}</p>
            <p v-if="project.stack.length" class="tech">{{ project.stack.join('  /  ') }}</p>
          </div>
        </div>
        <div class="row-actions">
          <button v-if="!project.hidden && project.id !== featured?.id" class="row-action" :disabled="saving"
            @click="save({ type: 'project', project, featured: true }, project.name + ' 已设为首页和「关于我」的代表项目。')">
            <Star :size="15" />设为代表项目
          </button>
          <button class="row-action" :disabled="saving" @click="open(project)"><PenLine :size="15" />编辑</button>
          <NuxtLink class="row-action emphasis" :to="{ path: '/admin/write/new', query: { project: project.id } }"><SquarePen :size="15" />写记录</NuxtLink>
          <ActionMenu :label="project.name" :disabled="saving">
            <button @click="pending = { project, remove: false, version: revision }">
              <Eye v-if="project.hidden" :size="16" /><EyeOff v-else :size="16" />{{ project.hidden ? '公开项目' : '隐藏项目' }}
            </button>
            <hr>
            <button class="danger" @click="pending = { project, remove: true, version: revision }"><Trash2 :size="16" />删除项目</button>
          </ActionMenu>
        </div>
      </article>
      <div v-if="!projects.length" class="empty">还没有项目，先为你的作品起个名字吧。</div>
    </div>
    <ProjectDialog v-if="opened" :project="editing" @close="closeProject"
      @saved="notify($event.name + (editing ? ' 已更新。' : ' 已创建，可以开始写记录了。'))" />
    <ConfirmAction v-if="pending" :action="action" :name="pending.project.name" :busy="saving" :danger="pending.remove"
      @confirm="confirm" @cancel="pending = undefined">
      <template v-if="pending.remove">
        项目将永久删除。关联的 {{ records(pending.project.id) }} 篇记录会保留并解除关联，相关草稿的定时发布将取消。
        <template v-if="pending.project.hidden">随项目隐藏的文章将转为已撤回。</template>
        <template v-if="pending.project.id === featured?.id">首页将改用排序最靠前的其他公开项目。</template>
      </template>
      <ProjectVisibility v-else :project="pending.project" :hidden="!pending.project.hidden" :published-count="publishedCount(pending.project.id)" />
    </ConfirmAction>
    <DeskNotice v-model="message" :error="failed" />
  </div>
</template>

<style scoped>
article { display: grid; grid-template-columns: 48px minmax(0, 1fr) auto; gap: 21px; align-items: center; padding: 27px 22px 27px 15px; }
article + article { border-top: 1px solid #e2eaf6; }
article.moving { opacity: .45; }
.before { box-shadow: inset 0 2px var(--accent); }
.after { box-shadow: inset 0 -2px var(--accent); }
.reorder { display: grid; grid-template-columns: 22px 28px; align-items: center; color: var(--muted); }
.grip { cursor: grab; grid-row: span 2; display: grid; height: 54px; align-items: center; }
.grip:active { cursor: grabbing; }
.grip svg { pointer-events: none; }
.reorder button { display: grid; place-items: center; height: 30px; border-radius: 7px; }
.reorder button:not(:disabled):hover { background: var(--pale); }
.reorder button:disabled { opacity: .24; }
.details { display: flex; align-items: center; gap: 20px; overflow-wrap: anywhere; }
.details img { flex: none; width: 122px; aspect-ratio: 1.6; object-fit: cover; border-radius: 6px; }
.hidden img { opacity: .55; filter: grayscale(.7); }
h2, h2 span { display: flex; align-items: center; }
h2 { gap: 5px 13px; flex-wrap: wrap; font-size: 21px; font-weight: 600; }
h2 a { min-width: 0; }
h2 a svg { display: inline; color: var(--muted); }
h2 span { gap: 5px; color: var(--accent); font-size: 13px; font-weight: 500; }
h2 .private { color: var(--muted); }
.details p { color: var(--secondary); font-size: 14px; margin-top: 4px; }
.details .tech { color: var(--muted); font: 13px/1.6 var(--mono); white-space: pre-wrap; }
@media (max-width: 990px) {
  .details img { width: 100px; }
  article { grid-template-columns: 48px minmax(0, 1fr); gap: 10px 18px; padding-block: 22px 12px; }
  .row-actions { grid-column: 2; justify-self: start; margin-left: -8px; flex-wrap: wrap; justify-content: flex-start; }
}
@media (max-width: 700px) {
  .details { gap: 12px; }
  .details img { width: 78px; }
  article { grid-template-columns: minmax(0, 1fr) 30px; gap: 12px; padding: 17px 13px 10px; }
  .drag-tip, .grip { display: none; }
  .reorder { grid-column: 2; grid-row: 1; grid-template-columns: 1fr; }
  .reorder button { height: 36px; }
  .row-actions { grid-column: 1 / -1; justify-content: flex-end; justify-self: stretch; margin-left: 0; }
  h2 { font-size: 19px; }
  .details p, .details .tech { font-size: 13px; }
}
@media (max-width: 420px) {
  article { gap: 7px; }
  .details img { display: none; }
  .row-actions { justify-content: space-between; }
  .row-action { padding-inline: 3px; gap: 4px; }
}
@media (max-width: 359px) { .row-action svg { display: none; } }
</style>
