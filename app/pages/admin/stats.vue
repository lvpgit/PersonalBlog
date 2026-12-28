<script setup lang="ts">
import { ArrowUpRight, ChevronRight, CircleHelp, Download, RefreshCw, UserRound, UsersRound } from '@lucide/vue'
import type { StatsOverview, ViewMetric, VisitDay } from '~/utils/stats'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '数据概览' })
const { statsEnabled } = usePortfolio()
const { session } = useStudio()
const period = ref(7)
const scopes = { views: '全站', articleViews: '文章详情', projectViews: '项目详情' }
const metric = ref<ViewMetric>('views')
const compare = ref(false)
const help = ref(false)
const { data, status, error, refresh } = await useFetch<StatsOverview>('/api/admin/stats', {
  key: 'studio-stats', query: { days: period }, lazy: true,
})
const loading = computed(() => status.value === 'pending')
const counts = computed(() => data.value && visitSummary(data.value))
const metrics = computed(() => {
  if (!counts.value || !data.value) return []
  const { today, yesterday, week, total } = counts.value
  return [
    { label: '今日浏览', value: today },
    { label: '昨日浏览', value: statsEnabled.value && !visitRecorded(data.value.days.at(-2)!) ? null : yesterday },
    { label: '近 7 天浏览', value: week }, { label: '累计浏览', value: total },
  ]
})
const previous = computed(() => data.value && previousTotals(data.value))
const comparing = computed(() => compare.value && !!previous.value)
const range = (days: VisitDay[]) => visitDate(days[0]!.date) + ' – ' + visitDate(days.at(-1)!.date)

watch(error, failure => {
  if (failure?.statusCode === 401) session.value = null
})
</script>

<template>
  <div class="dashboard">
    <div class="frame">
      <header>
        <div class="crumb">写作台 <ChevronRight :size="14" /><strong>数据概览</strong></div>
        <div class="tools">
          <button class="row-action" aria-haspopup="dialog" @click="help = true"><CircleHelp :size="16" />统计说明</button>
          <button class="secondary" :disabled="loading" @click="refresh()"><RefreshCw :size="15" />刷新</button>
        </div>
        <h1>数据概览</h1>
        <div class="zone">
          <span v-if="!statsEnabled" class="inactive">统计未开启</span>
          <span v-if="data">{{ data.days.at(-1)!.date.replaceAll('-', '.') }} · 北京时间</span>
        </div>
      </header>

      <p v-if="error" role="alert" class="empty">未能加载访问数据，请稍后刷新重试。</p>
      <p v-else-if="!data || !counts" role="status" class="empty">正在加载访问数据…</p>
      <div v-else class="report" :aria-busy="loading">
        <dl class="metrics">
          <div v-for="{ label, value } in metrics" :key="label">
            <dt>{{ label }}</dt>
            <dd :title="value?.toLocaleString('zh-CN') ?? '当天未采集'">{{ value == null ? '—' : visitCount(value) }}</dd>
          </div>
        </dl>

        <div class="period">
          <h2>访问趋势</h2>
          <span>{{ range(data.days) }} · 含今日</span>
          <div role="group" aria-label="统计周期">
            <button v-for="n in [7, 30]" :key="n" :aria-pressed="period === n" :disabled="loading"
              @click="period = n">近 {{ n }} 天</button>
          </div>
        </div>

        <div class="analysis">
          <section class="trend">
            <div class="controls">
              <div class="tabs" role="group" aria-label="浏览范围">
                <button v-for="(label, name) in scopes" :key="name" :aria-pressed="metric === name"
                  @click="metric = name">{{ label }}</button>
              </div>
              <label v-if="previous" class="compare">
                <input v-model="compare" type="checkbox">对比上期
              </label>
              <small v-else-if="statsEnabled" class="shortage">记录不足<span>，暂不对比</span></small>
            </div>
            <div class="legend">
              <span class="pv">浏览量 PV <strong :title="counts[metric].toLocaleString('zh-CN')">{{ visitCount(counts[metric]) }}</strong></span>
              <span v-if="comparing && previous" class="secondary-line">
                上期 {{ range(data.previousDays) }}
                <strong :title="previous[metric].toLocaleString('zh-CN')">{{ visitCount(previous[metric]) }}</strong>
              </span>
              <template v-else-if="metric === 'views'">
                <span class="secondary-line uv">访客数 UV <strong>日均 {{ counts.dailyAverage == null ? '—' : counts.dailyAverage.toLocaleString('zh-CN', { maximumFractionDigits: 1 }) }}</strong></span>
                <small v-if="counts.sampledDays && counts.sampledDays < data.days.length">UV 已采集 {{ counts.sampledDays }} 天</small>
              </template>
              <span v-if="previous" class="change" :class="{ up: counts[metric] > previous[metric], down: counts[metric] < previous[metric] }">
                较上期 {{ visitChange(counts[metric], previous[metric]) }}
              </span>
            </div>
            <VisitTrend :key="data.days.length" :days="data.days" :metric="metric" :previous="comparing ? data.previousDays : undefined">
              <div class="quiet">
                <template v-if="!statsEnabled">
                  <p>访问统计已关闭</p>
                  <button class="text-link" @click="help = true">查看开启方式 <ArrowUpRight :size="15" /></button>
                </template>
                <p v-else>{{ metric === 'views' ? '这段时间还没有访问记录' : '这段时间还没有' + scopes[metric] + '页浏览' }}</p>
              </div>
            </VisitTrend>
          </section>

          <dl class="profile">
            <div class="uv">
              <dt><UsersRound :size="16" />今日访客</dt>
              <dd :title="counts.todayVisitors?.toLocaleString('zh-CN')">{{ counts.todayVisitors == null ? '—' : visitCount(counts.todayVisitors) }}</dd>
            </div>
            <div>
              <dt><UserRound :size="16" />关于页浏览</dt>
              <dd :title="counts.about.toLocaleString('zh-CN')">{{ visitCount(counts.about) }}</dd>
            </div>
            <div>
              <dt><Download :size="16" />简历下载</dt>
              <dd :title="counts.downloads.toLocaleString('zh-CN')">{{ visitCount(counts.downloads) }}</dd>
            </div>
          </dl>
        </div>

        <div class="rankings">
          <StatsRanking label="文章" path="/articles/" :items="data.articles" :comparable="!!previous" :days="data.days.length" />
          <StatsRanking label="项目" path="/projects/" :items="data.projects" :comparable="!!previous" :days="data.days.length" />
        </div>
      </div>
    </div>

    <ShowcaseDialog v-if="help" class="desk-dialog" title="统计说明" @close="help = false">
      <div class="explanation">
        <p v-if="!statsEnabled">本机预览默认关闭统计。在后端环境中设置 <code>BLOG_STATS_ENABLED=true</code>，重启后端并刷新页面即可开启。关闭统计后会保留历史记录。</p>
        <p><strong>浏览量（PV）</strong>按北京时间逐日累计。打开或刷新公开页面计一次。页面内搜索、切换筛选、作者登录后的浏览和后台预览均不计入。</p>
        <p><strong>独立访客（UV）</strong>按浏览器去重。随机编号每天更换。禁用本地存储时只计浏览量。日均访客只计算已采集的日期，含今天和零访客日。未采集的日期显示「—」。</p>
        <p><strong>访问趋势</strong>中，文章和项目只统计详情页浏览，列表页计入全站。用鼠标、触摸或左右方向键查看每日数字。切换周期也会更新关于页浏览、简历下载和排行。</p>
        <p><strong>上期</strong>指本期之前相同天数的区间。本期含尚未结束的今天。两期每天都有记录时才提供对比。勾选后虚线改为上期浏览量。上期为零时直接显示新增次数。</p>
        <p><strong>排行</strong>仅列本期有浏览的公开内容前五名。横条以第一名为基准，变化值为比上期增加或减少的浏览次数。撤回文章或隐藏项目不影响历史浏览总量。</p>
        <p><strong>简历下载</strong>只统计访客请求完整 PDF 的次数。统计表不保存访客 IP、搜索词或个人标识。</p>
      </div>
    </ShowcaseDialog>
  </div>
</template>

<style scoped>
.dashboard { position: relative; container: stats / inline-size; padding-bottom: 60px; font-variant-numeric: tabular-nums; }
.frame { width: min(var(--desk-width), 100% - var(--gutter) * 2); margin: auto; }
header { display: grid; align-items: center; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'crumb tools' 'title zone'; }
.crumb, .tools, .zone, .period, .period div, .controls, .legend, .legend span, .compare, .profile dt { display: flex; align-items: center; }
.crumb { grid-area: crumb; gap: 12px; height: 64px; font-size: 13px; color: var(--muted); }
.crumb::before { content: ''; position: absolute; inset: 63px 0 auto; border-top: 1px solid var(--line); }
.crumb strong { color: var(--ink); font-weight: 550; }
.tools { grid-area: tools; gap: 12px; justify-self: end; }
.tools button { font-size: 13px; gap: 6px; min-height: 36px; border-radius: 8px; }
.tools .secondary { padding: 6px 13px; }
h1 { grid-area: title; font-size: 27px; font-weight: 650; letter-spacing: -.025em; }
h1, .zone { margin: 35px 0 25px; }
.zone { grid-area: zone; justify-content: flex-end; color: var(--muted); gap: 16px; font-size: 13px; }
.inactive { padding: 3px 9px; border-radius: 5px; background: var(--paper); color: var(--secondary); font-size: 12px; }
.report { --reference: #6773bd; --gap: clamp(24px, 3.8cqi, 54px); }
.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 22px 0; border-radius: 12px; background: var(--paper); }
.metrics div { padding: 0 clamp(16px, 2.8cqi, 45px); }
.metrics div + div { border-left: 1px solid var(--line); }
.metrics div:first-child dd { color: var(--accent); }
dt { font-size: 13px; color: var(--secondary); }
dd { font-size: clamp(27px, 2.75cqi, 38px); line-height: 1.26; font-weight: 600; letter-spacing: -.03em; margin-top: 6px; }
h2 { font-size: 18px; font-weight: 600; }
.period { margin: 30px 0 14px; gap: 14px; }
.period span, .legend, .profile dt svg { color: var(--muted); }
.period span { font-size: 13px; }
.period div { margin-left: auto; border-radius: 8px; padding: 3px; background: var(--paper); }
.period button { min-height: 31px; border-radius: 6px; padding: 4px 14px; font-size: 13px; color: var(--secondary); }
.period button[aria-pressed=true] { background: white; box-shadow: 0 1px 5px #1c41581f; color: var(--accent); font-weight: 600; }
.analysis { display: grid; grid-template-columns: minmax(0, 1fr) 21%; gap: var(--gap); }
.controls { flex-wrap: wrap; gap: 8px 14px; border-bottom: 1px solid var(--hairline); }
.tabs { gap: 25px; margin-right: auto; }
.tabs button { padding: 10px 0; font-size: 14px; }
.tabs button[aria-pressed=true] { font-weight: 600; }
.compare { gap: 7px; color: var(--secondary); font-size: 13px; cursor: pointer; min-height: 34px; }
.compare input { width: 15px; height: 15px; margin: 0; accent-color: var(--accent); cursor: pointer; }
.legend { flex-wrap: wrap; gap: 6px 22px; min-height: 26px; font-size: 13px; margin: 17px 0 10px; }
.legend span { gap: 7px; }
.legend .pv::before, .legend .secondary-line::before { content: ''; width: 18px; border-top: 2px solid var(--accent); }
.legend .secondary-line::before { border-top: 2px dashed var(--reference); }
.legend strong { color: var(--ink); font-weight: 550; }
.legend small, .shortage { font-size: 12px; color: var(--muted); }
.change { margin-left: auto; }
.up { color: #16725e; }
.down { color: #9c523c; }
.profile { display: grid; align-content: space-evenly; padding-left: var(--gap); border-left: 1px solid var(--hairline); }
.profile dt { gap: 8px; }
.profile dd { font-size: clamp(23px, 2.25cqi, 29px); }
.quiet { position: relative; display: grid; justify-items: center; gap: 6px; text-align: center; padding: 10px 20px; color: var(--secondary); background: white; font-size: 14px; }
.quiet button { min-height: 36px; gap: 5px; font-size: 13px; }
.rankings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--gap); margin-top: 38px; }
.rankings > :last-child { --bar-color: #909bce; }
.explanation { display: grid; gap: 14px; color: var(--secondary); font-size: 14px; line-height: 1.8; }
.explanation strong, code { font-weight: 550; color: var(--ink); }
code { font-family: var(--mono); overflow-wrap: anywhere; }
@media (max-width: 1000px) {
  header { grid-template-areas: 'title tools' 'zone zone'; padding: 21px 0 17px; row-gap: 6px; }
  .crumb { display: none; }
  h1, .zone { margin: 0; }
  .zone { justify-content: start; font-size: 12px; gap: 10px; }
}
@container stats (max-width: 930px) {
  .report { --gap: 24px; }
  .legend { column-gap: 14px; }
  .analysis { grid-template-columns: minmax(0, 1fr) 18%; }
  .profile dt { gap: 5px; }
  .profile dd { font-size: 23px; }
}
@container stats (max-width: 780px) {
  .analysis { grid-template-columns: minmax(0, 1fr); gap: 22px; }
  .profile { grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 18px 0 0; border: 0; border-top: 1px solid var(--hairline); }
  .profile div + div { padding-left: 20px; border-left: 1px solid var(--hairline); }
  .metrics { padding-block: 18px; }
  .metrics div { padding-inline: 14px; }
  .metrics dd { font-size: 24px; }
  .rankings { margin-top: 28px; }
}
@container stats (max-width: 700px) {
  h1 { font-size: 22px; }
  h2 { font-size: 17px; }
  .tools { gap: 4px; }
  .tools .secondary { min-height: 34px; padding: 5px 10px; }
  .period { margin: 22px 0 7px; gap: 10px; }
  .tabs { gap: 18px; }
  .tabs button { font-size: 13px; }
  .legend { font-size: 12px; gap: 6px 14px; margin: 12px 0 8px; }
  .rankings { grid-template-columns: minmax(0, 1fr); gap: 22px; }
}
@container stats (max-width: 570px) {
  .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 20px; padding: 16px 0; }
  .metrics div { padding-inline: 18px; }
  .metrics div:nth-child(3) { border: 0; }
  dt { font-size: 12px; }
  dd { margin-top: 4px; }
  .profile dt svg { display: none; }
  .profile div + div { padding-left: 13px; }
  .profile dd { font-size: 20px; }
  .period { flex-wrap: wrap; gap: 2px 8px; }
  .period span { order: 1; width: 100%; font-size: 12px; }
  .period button { padding: 5px 11px; }
  .legend span { gap: 5px; }
  .legend .pv::before, .legend .secondary-line::before { width: 14px; }
  .change { width: 100%; }
  .shortage span { display: none; }
  .compare { font-size: 12px; gap: 5px; }
  .compare input { width: 14px; height: 14px; }
  .quiet { padding-inline: 8px; }
}
@container stats (max-width: 365px) {
  .tools .secondary { padding-inline: 8px; }
  .tools .secondary svg { display: none; }
  .tabs { gap: 13px; }
  .controls { column-gap: 8px; }
  .legend { gap: 5px 8px; }
  .profile dd { font-size: 18px; }
}
</style>
