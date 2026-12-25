<script setup lang="ts">
import { ArrowUpRight, CircleHelp, Download, RefreshCw, UserRound, UsersRound } from '@lucide/vue'
import type { StatsOverview } from '~/utils/stats'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '数据概览' })
const { statsEnabled } = usePortfolio()
const { session } = useStudio()
const period = ref(7)
const help = ref(false)
const { data, status, error, refresh } = await useFetch<StatsOverview>('/api/admin/stats', {
  key: 'studio-stats', query: { days: period }, lazy: true,
})
const loading = computed(() => status.value === 'pending')
const counts = computed(() => data.value && visitSummary(data.value))
const metrics = computed(() => counts.value && [
  { label: '今日浏览', value: counts.value.today }, { label: '昨日浏览', value: counts.value.yesterday },
  { label: '近 7 天浏览', value: counts.value.week }, { label: '累计浏览', value: counts.value.total },
])
const rankings = computed(() => data.value && [
  { title: '文章排行', path: '/articles/', list: data.value.articles, empty: '暂无文章浏览记录' },
  { title: '项目排行', path: '/projects/', list: data.value.projects, empty: '暂无项目浏览记录' },
])

watch(error, failure => {
  if (failure?.statusCode === 401) session.value = null
})
</script>

<template>
  <div class="desk stats">
    <DeskHeading title="数据概览">
      <template #caption>
        <span v-if="data">{{ data.days.at(-1)!.date.replaceAll('-', '.') }} · </span>北京时间
        <span v-if="!statsEnabled"> · 统计未开启</span>
      </template>
      <div class="tools">
        <button class="row-action" aria-haspopup="dialog" @click="help = true"><CircleHelp :size="16" />统计说明</button>
        <button class="secondary" :disabled="loading" @click="refresh()"><RefreshCw :size="15" />刷新</button>
      </div>
    </DeskHeading>

    <p v-if="error" role="alert" class="sheets empty">未能加载访问数据，请稍后刷新重试。</p>
    <p v-else-if="!data || !counts" role="status" class="sheets empty">正在加载访问数据…</p>
    <div v-else class="sheets report" :aria-busy="loading">
      <dl class="metrics">
        <div v-for="{ label, value } in metrics" :key="label">
          <dt>{{ label }}</dt>
          <dd :title="value.toLocaleString()">{{ visitCount(value) }}</dd>
        </div>
      </dl>

      <div class="period">
        <h2>访问趋势</h2>
        <div role="group" aria-label="统计周期">
          <button v-for="n in [7, 30]" :key="n" :aria-pressed="period === n" :disabled="loading"
            @click="period = n">近 {{ n }} 天</button>
        </div>
      </div>

      <div class="analysis">
        <div>
          <div class="legend">
            <span :title="counts.period.toLocaleString()">浏览量 PV <strong>{{ visitCount(counts.period) }}</strong></span>
            <span class="uv">访客数 UV <strong>日均 {{ counts.dailyAverage == null ? '—' : counts.dailyAverage.toLocaleString('zh-CN', { maximumFractionDigits: 1 }) }}</strong></span>
            <small v-if="counts.sampledDays && counts.sampledDays < data.days.length">UV 已采集 {{ counts.sampledDays }} 天</small>
          </div>
          <VisitTrend :key="data.days.length" :days="data.days">
            <div class="quiet">
              <p>{{ statsEnabled ? '这段时间还没有访问记录' : '访问统计已关闭' }}</p>
              <span v-if="statsEnabled">首次访问后，这里会显示每日趋势。</span>
              <button v-else class="text-link" @click="help = true">查看开启方式 <ArrowUpRight :size="15" /></button>
            </div>
          </VisitTrend>
        </div>
        <dl class="profile">
          <div class="uv">
            <dt><UsersRound :size="17" />今日访客</dt>
            <dd :title="counts.todayVisitors?.toLocaleString()">{{ counts.todayVisitors == null ? '—' : visitCount(counts.todayVisitors) }}</dd>
          </div>
          <div>
            <dt><UserRound :size="17" />关于页浏览</dt>
            <dd :title="counts.about.toLocaleString()">{{ visitCount(counts.about) }}</dd>
          </div>
          <div>
            <dt><Download :size="17" />简历下载</dt>
            <dd :title="counts.downloads.toLocaleString()">{{ visitCount(counts.downloads) }}</dd>
          </div>
        </dl>
      </div>

      <div class="rankings">
        <section v-for="rank in rankings" :key="rank.path">
          <div class="title">
            <h2>{{ rank.title }}</h2>
            <span>近 {{ data.days.length }} 天</span>
            <span>浏览量</span>
          </div>
          <ol v-if="rank.list.length">
            <li v-for="(item, i) in rank.list" :key="item.id">
              <NuxtLink :to="rank.path + item.id" :style="{ '--share': item.views / rank.list[0]!.views }">
                <span class="order" aria-hidden="true">0{{ i + 1 }}</span>
                <span class="name" :title="item.title">{{ item.title }}</span>
                <span :title="item.views.toLocaleString()">{{ visitCount(item.views) }}</span>
              </NuxtLink>
            </li>
          </ol>
          <p v-else class="no-rank">{{ rank.empty }}</p>
        </section>
      </div>
    </div>

    <ShowcaseDialog v-if="help" title="统计说明" @close="help = false">
      <div class="explanation">
        <p v-if="!statsEnabled">本机预览默认关闭统计。正式上线时，在后端环境中设置 <code>BLOG_STATS_ENABLED=true</code>，重启后端并刷新页面即可开启。</p>
        <p>浏览量（PV）按北京时间逐日累计。打开或刷新公开页面计一次。页面内搜索、切换筛选、作者登录后的浏览和后台预览均不计入。</p>
        <p>独立访客（UV）按浏览器去重。同一天浏览多页只记一次，随机编号每天更换。更换设备、浏览器或清除本地存储可能重复计数。禁用本地存储时只计浏览量。</p>
        <p>日均访客取本周期已采集日期的平均值，含今天和零访客日。未采集的日期显示「—」，不参与平均。</p>
        <p>切换统计周期会同时更新趋势、关于我、简历下载和排行。排行只列当前公开内容的前五名。撤回文章或隐藏项目会移出排行，历史浏览量保留。</p>
        <p>简历下载单独统计访客请求完整 PDF 的次数。打开网页版简历不会增加下载次数。统计表不保存访客 IP、搜索词或个人标识。</p>
      </div>
    </ShowcaseDialog>
  </div>
</template>

<style scoped>
.tools, .period, .period div, .profile dt, .title { display: flex; align-items: center; }
.stats :deep(.desk-heading > svg) { right: 18%; }
.tools { gap: 10px; }
.tools button { font-size: 14px; }
.report { --space: clamp(24px, 3.2vw, 42px); --uv: #0a8077; font-variant-numeric: tabular-nums; padding-inline: var(--space); }
h2 { font: 620 21px/1.5 var(--serif); }
.metrics { display: grid; grid-template-columns: repeat(4, 1fr); padding-block: 32px; border-bottom: 1px solid var(--hairline); }
.metrics div { padding-left: var(--space); border-left: 1px solid var(--hairline); min-width: 0; }
.metrics div:first-child { border: 0; padding-left: 0; color: var(--accent); }
dt { font-size: 14px; color: var(--secondary); }
dd { margin-top: 8px; font: 540 clamp(30px, 3vw, 39px)/1.25 var(--serif); letter-spacing: -.025em; overflow-wrap: anywhere; }
.period, .title { gap: 14px; }
.period { margin: 26px 0 12px; }
.title span, .no-rank, .quiet { color: var(--muted); font-size: 13px; }
.period div { margin-left: auto; padding: 3px; border-radius: 10px; background: #eef3fb; }
.period button { padding: 6px 15px; min-height: 34px; font-size: 14px; color: var(--secondary); border-radius: 7px; }
.period button[aria-pressed=true] { background: white; box-shadow: 0 1px 5px #152d5617; color: var(--accent); font-weight: 550; }
.legend, .legend span { display: flex; align-items: center; flex-wrap: wrap; }
.legend { gap: 5px 22px; color: var(--secondary); font-size: 13px; margin-bottom: 8px; }
.legend span { gap: 7px; }
.legend span::before { content: ''; width: 20px; border-top: 2px solid var(--accent); }
.legend .uv::before { border-top: 2px dashed var(--uv); }
.legend strong { color: var(--ink); font-weight: 550; }
.legend small { color: var(--muted); font-size: 12px; }
.analysis { display: grid; grid-template-columns: minmax(0, 1fr) 23%; gap: var(--space); padding-bottom: 32px; }
.profile { display: grid; align-content: space-evenly; padding-left: var(--space); border-left: 1px solid var(--hairline); }
.profile dt { gap: 9px; }
.profile dt svg { color: var(--accent); }
.profile .uv :is(svg, dd) { color: var(--uv); }
.profile dd { font-size: 28px; margin-top: 4px; }
.quiet { position: relative; text-align: center; display: grid; gap: 6px; padding: 7px 18px; background: #fefeff; }
.quiet p { color: var(--secondary); font: 550 16px/1.6 var(--serif); }
.quiet button { font-size: 14px; min-height: 36px; }
.rankings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: calc(2 * var(--space)); border-top: 1px solid var(--hairline); padding: 30px 0 36px; }
.title { margin-bottom: 16px; }
.title span:last-child { margin-left: auto; }
.no-rank { text-align: center; padding-block: 26px; }
ol { list-style: none; padding: 0; }
li + li { margin-top: 7px; }
li a { display: grid; grid-template-columns: auto 1fr auto; gap: 15px; align-items: baseline; isolation: isolate; position: relative; font-size: 15px; padding: 10px 12px; }
li a::before { position: absolute; content: ''; inset: 0; width: calc(100% * var(--share)); z-index: -1; border-radius: 5px; background: #edf3ff; }
section + section a::before { background: #ebf7f7; }
.order { font: 13px var(--mono); color: var(--muted); }
.name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.explanation { display: grid; gap: 16px; color: var(--secondary); font-size: 15px; line-height: 1.85; }
code { font-family: var(--mono); color: var(--ink); }
@media (max-width: 850px) {
  .analysis { grid-template-columns: 1fr; gap: 26px; padding-bottom: 22px; }
  .profile { grid-template-columns: repeat(3, 1fr); padding: 18px 0 0; border: none; border-top: 1px solid var(--hairline); }
  .profile div + div { padding-left: var(--space); border-left: 1px solid var(--hairline); }
  .profile dd { font-size: 25px; }
  .rankings { gap: var(--space); }
  li a { gap: 9px; font-size: 14px; padding-inline: 8px; }
}
@media (max-width: 700px) {
  .report { --space: 19px; }
  .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 25px; padding-block: 24px; }
  .metrics div:nth-child(3) { border: 0; padding: 0; }
  dt { font-size: 13px; }
  dd { font-size: 27px; margin-top: 4px; }
  h2 { font-size: 18px; }
  .rankings { grid-template-columns: 1fr; padding-block: 23px; gap: 30px; }
  .period, .title { gap: 10px; }
  .period button { font-size: 13px; padding: 6px 11px; }
  .period { flex-wrap: wrap; margin: 20px 0 10px; }
  .quiet { padding-inline: 6px; }
  .no-rank { padding-block: 13px; }
}
@media (max-width: 500px) {
  .legend { font-size: 12px; gap: 4px 14px; }
  .legend span { gap: 5px; }
  .legend span::before { width: 15px; }
  .profile dt svg { display: none; }
  .profile div + div { padding-left: 12px; }
  .profile dd { font-size: 21px; }
  .tools { gap: 3px; }
  .tools button { font-size: 13px; gap: 4px; }
  .secondary { padding: 8px 10px; }
}
@media (max-width: 370px) {
  .tools svg { display: none; }
  .report { --space: 14px; }
  .period button { padding-inline: 8px; }
  .title { gap: 6px; }
  .title span { font-size: 12px; }
  .profile dt { gap: 5px; }
}
</style>
