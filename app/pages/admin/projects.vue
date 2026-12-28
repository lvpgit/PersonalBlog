<script setup lang="ts">
import { ArrowUpRight, ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, GripVertical, Link2, PenLine, Plus, SquarePen, Star, Trash2 } from '@lucide/vue'
import type { PortfolioChange, Project } from '~/utils/portfolio'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '项目管理' })
const { managed: projects, featured, revision, savePortfolio, saving } = usePortfolio()
interface Counts { id: string, total: number, published: number }
const { data: counts, refresh, error } = await useStudioList<Counts[]>('projects/counts', [])
if (error.value) throw error.value
const { search, filter, tabs, filtered } = useDeskFilter(projects, ['公开', '已隐藏'],
  p => p.hidden ? '已隐藏' : '公开',
  (p, term) => [p.name, p.title, p.status, p.summary, ...p.stack].some(text => text.toLowerCase().includes(term)))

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
  event.dataTransfer!.setData('text/plain', filtered.value[index]!.id)
}

function endDrag() {
  dragging.value = target.value = undefined
}

function move(from: number | undefined, to: number) {
  endDrag()
  if (from === undefined || from === to || saving.value) return
  const order = filtered.value.map(p => p.id)
  const [id] = order.splice(from, 1)
  order.splice(to, 0, id!)
  // 只交换命中筛选的项目，其他项目留在原位。
  const included = new Set(order)
  let index = 0
  const ids = projects.value.map(p => included.has(p.id) ? order[index++]! : p.id)
  save({ type: 'order', ids }, '项目顺序已更新。')
}
</script>

<template>
  <DeskCollection v-model="search" v-model:filter="filter" title="项目管理" kind="项目" :counts="tabs"
    placeholder="搜索项目名、简介或技术栈">
    <template #actions>
      <button class="primary" @click="open()"><Plus :size="18" />新建项目</button>
    </template>
    <template #tools>
      <span v-if="filtered.length > 1" class="sort-hint">
        <GripVertical :size="15" />{{ filtered.length === projects.length ? '拖动或用箭头排序' : '仅调整筛选结果的顺序' }}
      </span>
    </template>

    <div v-if="projects.length" class="sheets collection-list project-list">
      <header aria-hidden="true">
        <span>排序</span><span>项目名称</span><span>技术栈</span><span>状态</span><span>关联文章</span><span>操作</span>
      </header>
      <article v-for="(project, index) in filtered" :key="project.id"
        :class="{ hidden: project.hidden, moving: dragging === index,
          before: dragging !== undefined && target === index && dragging > index,
          after: dragging !== undefined && target === index && dragging < index }"
        @dragover.prevent="target = index" @drop.prevent="move(dragging, index)">
        <div class="reorder">
          <span :draggable="!saving" title="拖动排序" class="grip" @dragstart="startDrag($event, index)" @dragend="endDrag">
            <GripVertical :size="19" />
          </span>
          <button :disabled="saving || index === 0" :aria-label="'上移 ' + project.name" title="上移" @click="move(index, index - 1)"><ChevronUp :size="17" /></button>
          <button :disabled="saving || index === filtered.length - 1" :aria-label="'下移 ' + project.name" title="下移" @click="move(index, index + 1)"><ChevronDown :size="17" /></button>
        </div>
        <div class="identity">
          <img v-if="project.cover" :src="thumbnailUrl(project.cover)" loading="lazy" alt="">
          <div>
            <h2 :id="'project-' + project.id">
              <template v-if="project.hidden">{{ project.name }}</template>
              <NuxtLink v-else :to="'/projects/' + project.id">{{ project.name }}<ArrowUpRight :size="14" /></NuxtLink>
            </h2>
            <p v-if="project.title || project.summary" class="description">{{ project.title || project.summary }}</p>
          </div>
        </div>
        <div class="stack" :title="project.stack.join(' · ')">{{ project.stack.join(' · ') || '—' }}</div>
        <div class="state">
          <span v-if="project.hidden" class="visibility"><EyeOff :size="14" />已隐藏</span>
          <span v-else-if="project.id === featured?.id" class="visibility featured"><Star :size="14" fill="currentColor" />代表项目</span>
          <span v-else class="visibility visible"><Eye :size="14" />公开</span>
          <small v-if="project.status">{{ project.status }}</small>
        </div>
        <NuxtLink class="count-link" :to="{ path: '/admin', query: { project: project.id } }"
          :aria-describedby="'project-' + project.id" title="查看关联记录，同一篇的草稿和发布稿只计一次">
          {{ records(project.id) }} 篇记录<ChevronRight :size="14" />
        </NuxtLink>
        <div class="row-actions">
          <NuxtLink class="row-action emphasis" :to="{ path: '/admin/write/new', query: { project: project.id } }"><SquarePen :size="15" />写记录</NuxtLink>
          <button v-if="!project.hidden && project.id !== featured?.id" class="row-action" aria-label="设为代表项目"
            title="设为代表项目" :disabled="saving" @click="save({ type: 'project', project, featured: true }, project.name + ' 已设为首页和「关于我」的代表项目。')">
            <Star :size="16" />
          </button>
          <button class="row-action" aria-label="编辑" title="编辑项目" :disabled="saving" @click="open(project)"><PenLine :size="16" /></button>
          <ActionMenu :label="project.name" :disabled="saving">
            <button @click="navigateTo('/admin/links?target=projects/' + project.id)"><Link2 :size="16" />查看引用</button>
            <button @click="pending = { project, remove: false, version: revision }">
              <Eye v-if="project.hidden" :size="16" /><EyeOff v-else :size="16" />{{ project.hidden ? '公开项目' : '隐藏项目' }}
            </button>
            <hr>
            <button class="danger" @click="pending = { project, remove: true, version: revision }"><Trash2 :size="16" />删除项目</button>
          </ActionMenu>
        </div>
      </article>
    </div>
    <div v-else class="empty">
      <h2>还没有项目</h2>
      <p>新建一个项目，记录用到的技术和开发过程。</p>
    </div>
    <template #dialogs>
      <ProjectDialog v-if="opened" :project="editing" @close="closeProject"
        @saved="notify($event.name + (editing ? ' 已更新。' : ' 已创建，可以开始写记录了。'))" />
      <ConfirmAction v-if="pending" :action="action" :name="pending.project.name" :busy="saving" :danger="pending.remove"
        :impact="pending.project.hidden ? undefined : { path: '/projects/' + pending.project.id, hide: !pending.remove }"
        @confirm="confirm" @cancel="pending = undefined">
        <template v-if="pending.remove">
          项目将永久删除。关联的 {{ records(pending.project.id) }} 篇记录会保留并解除关联，相关草稿的定时发布将取消。
          <template v-if="pending.project.hidden">随项目隐藏的文章将转为已撤回。</template>
          <template v-if="pending.project.id === featured?.id">首页将改用排序最靠前的其他公开项目。</template>
        </template>
        <ProjectVisibility v-else :project="pending.project" :hidden="!pending.project.hidden" :published-count="publishedCount(pending.project.id)" />
      </ConfirmAction>
      <DeskNotice v-model="message" :error="failed" />
    </template>
  </DeskCollection>
</template>

<style scoped>
.project-list { --tracks: 48px minmax(0, 1.45fr) minmax(0, 1fr) 100px 100px 202px; }
.project-list header span:first-child { text-align: center; }
.sort-hint, .identity, .state { display: flex; align-items: center; }
.sort-hint { gap: 5px; font-size: 12px; }
.identity { gap: 14px; }
.identity > div { min-width: 0; }
.identity img { flex: none; width: clamp(64px, 7cqi, 100px); aspect-ratio: 1.55; object-fit: cover; border-radius: 6px; }
.hidden img { filter: grayscale(.6); }
.stack { color: var(--secondary); font-size: 13px; overflow-wrap: anywhere; }
.state { flex-direction: column; align-items: start; gap: 3px; }
.state small { font-size: 12px; color: var(--muted); }
.featured { color: var(--accent); }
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
@container collection (max-width: 1090px) {
  .project-list { --tracks: 48px minmax(0, 1.55fr) minmax(0, 1fr) 82px 85px 192px; }
  .identity { gap: 9px; }
}
@container collection (max-width: 920px) {
  .project-list { --tracks: 48px minmax(0, 1fr) 85px 85px 192px; }
  .project-list header span:nth-child(3) { display: none; }
  .project-list article { grid-template-areas: 'order identity state count actions' 'order stack state count actions'; row-gap: 5px; }
  .reorder { grid-area: order; }
  .project-list .identity { grid-area: identity; }
  .state { grid-area: state; }
  .stack { grid-area: stack; font-size: 12px; color: var(--muted); }
  .project-list .count-link { grid-area: count; }
  .project-list .row-actions { grid-area: actions; }
}
@container collection (max-width: 760px) {
  .project-list article {
    grid-template-columns: minmax(75px, auto) 1fr 32px;
    grid-template-areas: 'identity identity order' 'stack stack order' 'state state order' 'count actions actions';
  }
  .reorder { grid-template-columns: 1fr; }
  .reorder button { height: 36px; }
  .grip { display: none; }
  .state { flex-direction: row; align-items: center; gap: 10px; }
  .state .visibility { font-size: 12px; }
  .identity img { width: 70px; }
  .identity { align-items: start; }
  .stack { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
}
@container collection (max-width: 375px) {
  .identity img { width: 55px; }
  .project-list .row-actions .row-action:first-child { padding-inline: 5px; gap: 4px; }
}
</style>
