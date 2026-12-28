<script setup lang="ts">
import type { ViewMetric, VisitDay } from '~/utils/stats'

const props = defineProps<{ days: VisitDay[], metric: ViewMetric, previous?: VisitDay[] }>()
const gradient = useId()
const selected = ref<number>()
const main = computed(() => props.days.map(day => visitRecorded(day) ? day[props.metric] : null))
const reference = computed(() => {
  if (props.previous) return props.previous.map(day => day[props.metric])
  return props.metric === 'views' ? props.days.map(day => day.visitors) : []
})
const peak = computed(() => Math.max(...[...main.value, ...reference.value].map(n => n ?? 0)))
const ticks = computed(() => visitTicks(peak.value))
const max = computed(() => ticks.value.at(-1)!)
const x = (i: number) => i * 100 / (props.days.length - 1)
const y = (views: number) => 100 - views * 100 / max.value
const labels = computed(() => Array.from({ length: 7 }, (_, i) => Math.round(i * (props.days.length - 1) / 6)))
const index = computed(() => selected.value ?? props.days.length - 1)
const value = computed(() => {
  const i = index.value
  const label = visitDate(props.days[i]!.date) + ' · 浏览 ' + (main.value[i]?.toLocaleString('zh-CN') ?? '—')
  if (props.previous) return label + ' · 上期 ' + visitDate(props.previous[i]!.date) + ' 浏览 ' + reference.value[i]!.toLocaleString('zh-CN')
  return props.metric === 'views' ? label + ' · 访客 ' + (reference.value[i]?.toLocaleString('zh-CN') ?? '—') : label
})

// 按连续记录分段，折线与填色都不跨过未采集的日期。
function path(values: (number | null)[], fill = false) {
  return values.map((n, i) => {
    if (n == null) return ''
    const begin = values[i - 1] == null
    const end = values[i + 1] == null
    const left = begin && fill ? 'M' + x(i) + ',100 L' : begin ? 'M' : 'L'
    return left + x(i) + ',' + y(n) + (end && fill ? ' L' + x(i) + ',100 Z' : '')
  }).join(' ')
}
const line = computed(() => path(main.value))
const area = computed(() => path(main.value, true))
const secondLine = computed(() => path(reference.value))

function hover(event: PointerEvent) {
  if (event.pointerType !== 'mouse' && event.type !== 'pointerdown') return
  const slider = event.currentTarget as HTMLInputElement
  // 触屏点选不一定聚焦滑块，主动聚焦后点到图外即可关闭提示。
  if (event.pointerType !== 'mouse') slider.focus({ preventScroll: true })
  const fraction = Math.min(1, Math.max(0, event.offsetX / slider.clientWidth))
  selected.value = Math.round(fraction * (props.days.length - 1))
}
</script>

<template>
  <div class="chart" :class="{ wide: max >= 10000 }">
    <div class="plot">
      <div v-for="tick in ticks" :key="tick" class="gridline" :style="{ top: y(tick) + '%' }">
        <span v-if="!tick || peak">{{ visitCount(tick) }}</span>
      </div>
      <svg v-if="peak" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient :id="gradient" x1="0" y1="0" x2="0" y2="1">
            <stop stop-color="currentColor" stop-opacity=".17" />
            <stop offset="1" stop-color="currentColor" stop-opacity=".01" />
          </linearGradient>
        </defs>
        <path :d="area" :fill="'url(#' + gradient + ')'" />
        <path :d="line" stroke="currentColor" stroke-width="2.3" fill="none"
          stroke-linejoin="round" vector-effect="non-scaling-stroke" />
        <path v-if="secondLine" :d="secondLine" stroke="var(--reference)" stroke-width="1.8" fill="none"
          stroke-dasharray="5 4" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      </svg>
      <span v-for="i in labels" :key="i" class="date" :style="{ left: x(i) + '%' }">{{ visitDate(days[i]!.date) }}</span>
      <template v-if="peak">
        <div v-if="selected != null" class="guide" :style="{ left: x(index) + '%' }" />
        <template v-for="(series, j) in [main, reference]" :key="j">
          <template v-for="(n, i) in series" :key="i">
            <i v-if="n != null && (days.length === 7 || i === index || series[i - 1] == null || series[i + 1] == null)"
              :class="{ reference: j, active: i === index }" :style="{ left: x(i) + '%', top: y(n) + '%' }" />
          </template>
        </template>
        <output v-if="selected != null" :class="{ below: (main[index] ?? 0) > max * .7 }"
          :style="{ left: x(index) + '%', top: y(main[index] ?? 0) + '%', '--offset': -x(index) + '%' }">
          {{ value }}
        </output>
        <input type="range" :aria-label="previous ? '按日期查看浏览量与上期对比' : metric === 'views' ? '按日期查看浏览量和访客数' : '按日期查看浏览量'"
          min="0" :max="days.length - 1" :value="index" :aria-valuetext="value"
          @input="selected = ($event.target as HTMLInputElement).valueAsNumber" @focus="selected = index"
          @pointerdown="hover" @pointermove="hover" @pointerleave="$event.pointerType === 'mouse' && (selected = undefined)"
          @blur="selected = undefined">
      </template>
      <slot v-else />
    </div>
  </div>
</template>

<style scoped>
.chart { padding: 25px 18px 34px 42px; font: 12px/1.5 var(--sans); font-variant-numeric: tabular-nums; color: var(--muted); }
.chart.wide { padding-left: 58px; }
.plot { display: grid; place-items: center; height: clamp(155px, 14vw, 218px); position: relative; }
.plot:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 3px; }
.gridline { position: absolute; width: 100%; border-top: 1px dashed var(--line); }
.gridline:first-child { border-top-style: solid; }
.gridline span { position: absolute; right: calc(100% + 11px); translate: 0 -50%; white-space: nowrap; }
svg, input { position: absolute; inset: 0; height: 100%; width: 100%; }
svg { overflow: visible; color: var(--accent); }
.date, i, output, .guide { position: absolute; }
.date { top: calc(100% + 12px); translate: -50% 0; }
i { translate: -50% -50%; width: 7px; height: 7px; border-radius: 50%; background: white; border: 2px solid var(--accent); }
.active { width: 11px; height: 11px; background: var(--accent); border-color: white; box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 14%, transparent); }
.reference { border-color: var(--reference); border-radius: 2px; }
.reference.active { background: var(--reference); border-color: white; box-shadow: 0 0 0 4px #5d6fc421; }
.guide { inset-block: 0; border-left: 1px dashed #97a8c0; }
output { padding: 6px 10px; border-radius: 7px; background: var(--ink); color: white; translate: var(--offset) calc(-100% - 12px); width: max-content; max-width: 100%; overflow-wrap: anywhere; }
output.below { translate: var(--offset) 12px; }
input { margin: 0; opacity: 0; cursor: crosshair; }
@media (max-width: 520px) {
  .chart { font-size: 11px; padding-right: 14px; padding-left: 38px; }
  .chart.wide { padding-left: 52px; }
  .date:nth-of-type(even) { display: none; }
  .gridline span { right: calc(100% + 7px); }
}
</style>
