<script setup lang="ts">
import { ArrowUpRight, CircleAlert, CircleCheck, Clock3, Globe, LockKeyhole, Send } from '@lucide/vue'
import { beijingMinute, publicationTime, type Article } from '~/utils/notebook'
import type { SourcePosition } from '~/utils/markdown'
import type { PublicationReport } from '~/utils/publication'

const props = defineProps<{
  article: Article, report: PublicationReport, hidden?: boolean, action: string,
  scheduling: boolean, scheduledAt?: number, offline: boolean
}>()
const emit = defineEmits<{
  close: []
  edit: [field: 'title' | 'body' | 'summary', target?: SourcePosition]
  publish: [time?: number]
}>()
const missing = computed(() => !props.article.title ? 'title' : !props.article.body.trim() ? 'body' : undefined)
const now = Date.now()
const nextHour = beijingMinute(now + 3_600_000)
const tomorrow = beijingMinute(now + 86_400_000).slice(0, 10) + 'T09:00'
const time = ref(props.scheduledAt ? beijingMinute(props.scheduledAt) : nextHour)
const invalid = ref(false)
const confirmLabel = computed(() => {
  if (!props.scheduling) return props.report.hasProblems ? '仍然发布' : props.action
  if (props.report.hasProblems) return '仍然定时'
  return props.scheduledAt ? '确认改期' : '确认定时'
})

function confirm() {
  if (!props.scheduling) return emit('publish')
  const at = publicationTime(time.value)
  if (!(at > Date.now())) {
    invalid.value = true
    return
  }
  emit('publish', at)
}
</script>

<template>
  <ShowcaseDialog :title="scheduling ? '定时发布' : '发布检查'" class="publish-check" @close="$emit('close')">
    <section>
      <h2>{{ article.title || '未命名文章' }}</h2>
      <p class="visibility" :class="{ warning: hidden }">
        <template v-if="hidden && scheduling"><LockKeyhole :size="14" />所属项目已隐藏，请先公开项目或更改文章归属。</template>
        <template v-else-if="hidden"><LockKeyhole :size="14" />所属项目已隐藏，项目公开后访客才能阅读。</template>
        <template v-else><Globe :size="14" />发布后所有访客可见</template>
      </p>
      <div v-if="scheduling && !hidden" class="schedule">
        <label for="publish-at">发布时间 <span>北京时间</span></label>
        <div class="choices">
          <input id="publish-at" v-model="time" type="datetime-local" required :min="beijingMinute(now + 60_000)"
            max="9999-12-31T23:59" :aria-invalid="invalid" aria-describedby="schedule-help" @input="invalid = false">
          <button @click="time = nextHour; invalid = false">一小时后</button>
          <button @click="time = tomorrow; invalid = false">明早九点</button>
        </div>
        <p v-if="invalid" id="schedule-help" role="alert" class="error-text">请选择未来的发布时间。</p>
        <p v-else id="schedule-help">到时由服务器发布，关闭浏览器不影响预约。保存新的改动会取消定时。</p>
      </div>
      <p v-else-if="!scheduling && scheduledAt" class="hint">现在发布会取消原来的定时安排。</p>
      <p v-if="report.syntaxIssues" class="hint">点击问题可定位到正文。无法排版的内容将显示源码。</p>
      <div class="row" :class="{ required: missing }">
        <component :is="missing ? CircleAlert : CircleCheck" :size="18" />
        <h3>标题与正文</h3>
        <button v-if="missing" @click="$emit('edit', missing)">{{ missing === 'title' ? '填写标题' : '填写正文' }} <ArrowUpRight :size="15" /></button>
        <span v-else>已填写</span>
      </div>
      <div class="row" :class="{ warning: !article.summary }">
        <component :is="article.summary ? CircleCheck : CircleAlert" :size="18" />
        <h3>文章摘要</h3>
        <span v-if="article.summary">已填写</span>
        <template v-else>
          <button @click="$emit('edit', 'summary')">补充摘要 <ArrowUpRight :size="15" /></button>
          <p>摘要选填。留空时，分享卡片会取正文片段或文章标题。</p>
        </template>
      </div>
      <template v-for="group in report.groups" :key="group.title">
        <div class="row" :class="{ warning: group.problems.length }">
          <component :is="group.problems.length ? CircleAlert : CircleCheck" :size="18" />
          <h3>{{ group.title }}</h3>
          <span v-if="group.problems.length" class="warning">{{ group.problems.length }} 处待确认</span>
          <span v-else>{{ group.passed }}</span>
          <p v-if="group.problems.length && group.hint">{{ group.hint }}</p>
        </div>
        <ul v-if="group.problems.length" :aria-label="group.title">
          <li v-for="(problem, index) in group.problems" :key="index">
            <button @click="$emit('edit', 'body', problem)">
              <span>第 {{ problem.line }} 行</span>
              <strong :title="problem.label">{{ problem.label }}</strong>
              <span class="warning">{{ problem.issue }}</span><ArrowUpRight :size="15" />
            </button>
          </li>
        </ul>
      </template>
    </section>
    <footer>
      <button class="secondary" @click="$emit('close')">返回编辑</button>
      <button class="primary" :disabled="!!missing || offline || (scheduling && hidden)" @click="confirm">
        <Clock3 v-if="scheduling" :size="15" /><Send v-else :size="15" />{{ confirmLabel }}
      </button>
    </footer>
  </ShowcaseDialog>
</template>

<style scoped>
.publish-check[open] { display: flex; flex-direction: column; width: min(548px, 100% - 28px); max-height: calc(100dvh - 28px); overflow: hidden; }
h2 { font: 650 23px/1.5 var(--serif); }
.visibility, button, footer { display: flex; align-items: center; gap: 7px; }
.visibility, .row span, .row p { color: var(--muted); font-size: 13px; }
.visibility { margin: 7px 0 16px; }
.hint { margin: -7px 0 14px; font-size: 13px; color: var(--secondary); line-height: 1.65; }
.schedule { margin: 0 0 16px; padding: 14px 16px; border-radius: 10px; background: #eef4ff; font-size: 14px; }
.schedule label { font-weight: 550; }
.schedule label span { margin-left: 5px; font-weight: 400; font-size: 12px; color: var(--muted); }
.choices { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 15px; margin: 9px 0; }
.choices input { min-width: 0; width: 100%; flex: 1 1 205px; padding: 9px; border: 1px solid #bdcfee; border-radius: 7px; background: white; font: 15px var(--sans); }
.choices button { color: var(--accent); min-height: 33px; font-size: 13px; }
.choices button:hover { text-decoration: underline; }
.schedule p { font-size: 13px; line-height: 1.65; }
.schedule p:not(.error-text) { color: var(--secondary); }
section { min-height: 0; overflow-y: auto; scrollbar-width: thin; scroll-padding: 6px; border-bottom: 1px solid var(--line); }
.row { display: grid; grid-template-columns: auto 1fr auto; align-items: center; column-gap: 10px; padding: 12px 0; min-height: 56px; border-top: 1px solid var(--hairline); }
.row > svg { color: #17735b; }
.row h3 { font-size: 15px; font-weight: 550; color: var(--ink); }
.row p { grid-column: 2 / -1; margin-top: 4px; }
.row button { color: var(--accent); font-size: 14px; min-height: 34px; }
.row button:hover { text-decoration: underline; }
.required > svg { color: #ae332b; }
.warning, .row.warning > svg, .row span.warning { color: #895018; }
ul { padding: 0; list-style: none; margin: -3px 0 12px; }
li + li { margin-top: 4px; }
li svg { color: var(--accent); }
li button { width: 100%; text-align: left; font-size: 13px; min-height: 42px; gap: 10px; padding-inline: 10px; background: color-mix(in srgb, var(--pale) 55%, transparent); border-radius: 6px; }
li button:hover { background: var(--pale); }
li button:focus-visible { outline-offset: -2px; }
li span { color: var(--muted); flex: none; }
li strong { font: 500 13px/1.65 var(--mono); flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
footer { flex: none; justify-content: flex-end; gap: 12px; padding-top: 18px; }
@media (max-width: 520px) {
  .schedule { padding: 12px; }
  .choices input { flex-basis: 100%; font-size: 16px; }
  .choices { margin-bottom: 2px; }
  h2 { font-size: 20px; }
  .row { min-height: 48px; padding: 9px 0; }
  .row p { margin-top: 2px; }
  li button { display: grid; grid-template-columns: auto 1fr auto; gap: 2px 8px; padding: 7px 9px; min-height: 44px; }
  li strong { grid-column: 1 / 3; grid-row: 2; }
  li button svg { grid-column: 3; grid-row: 1 / 3; }
  li .warning { overflow-wrap: anywhere; }
  footer { gap: 8px; padding-top: 14px; }
  footer button { padding-inline: 12px; }
}
</style>
