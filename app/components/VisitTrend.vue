<script setup lang="ts">
import type { VisitDay } from '~/utils/stats'

const props = defineProps<{ days: VisitDay[] }>()
const gradient = useId()
const selected = ref<number>()
const peak = computed(() => Math.max(...props.days.map(d => d.views)))
const ticks = computed(() => visitTicks(peak.value))
const max = computed(() => ticks.value.at(-1)!)
const x = (i: number) => i * 100 / (props.days.length - 1)
const y = (views: number) => 100 - views * 100 / max.value
const points = computed(() => props.days.map((d, i) => x(i) + ',' + y(d.views)).join(' '))
// 未开启统计的日期留白，避免把缺失的 UV 描绘成零。
const visitorLine = computed(() => props.days.map((day, i) => {
  if (day.visitors == null) return ''
  const command = props.days[i - 1]?.visitors == null ? 'M' : 'L'
  return command + x(i) + ',' + y(day.visitors)
}).join(' ').trim())
const labels = computed(() => Array.from({ length: 7 }, (_, i) => Math.round(i * (props.days.length - 1) / 6)))
const index = computed(() => selected.value ?? props.days.length - 1)
const active = computed(() => props.days[index.value]!)
const value = computed(() => {
  const { date, views, visitors } = active.value
  return date.slice(5).replace('-', '/') + ' · 浏览 ' + views.toLocaleString() + ' · 访客 ' + (visitors?.toLocaleString() ?? '—')
})

function hover(event: PointerEvent) {
  if (event.pointerType !== 'mouse' && event.type !== 'pointerdown') return
  const width = (event.currentTarget as HTMLInputElement).clientWidth
  const fraction = Math.min(1, Math.max(0, event.offsetX / width))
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
        <polygon :points="'0,100 ' + points + ' 100,100'" :fill="'url(#' + gradient + ')'" />
        <polyline :points="points" stroke="currentColor" stroke-width="2.4" fill="none"
          stroke-linejoin="round" vector-effect="non-scaling-stroke" />
        <path v-if="visitorLine" :d="visitorLine" stroke="var(--uv)" stroke-width="2" fill="none"
          stroke-dasharray="5 4" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      </svg>
      <span v-for="i in labels" :key="i" class="date" :style="{ left: x(i) + '%' }">
        {{ days[i]!.date.slice(5).replace('-', '/') }}
      </span>
      <template v-if="peak">
        <template v-if="days.length === 7">
          <i v-for="(day, i) in days" :key="day.date" :style="{ left: x(i) + '%', top: y(day.views) + '%' }" />
        </template>
        <div v-if="selected != null" class="guide" :style="{ left: x(index) + '%' }" />
        <i class="active" :style="{ left: x(index) + '%', top: y(active.views) + '%' }" />
        <template v-for="(day, i) in days" :key="day.date">
          <i v-if="day.visitors != null && (days.length === 7 || i === index || days[i - 1]?.visitors == null)"
            class="visitor" :class="{ active: i === index }" :style="{ left: x(i) + '%', top: y(day.visitors) + '%' }" />
        </template>
        <output v-if="selected != null" :style="{ left: x(index) + '%', top: y(active.views) + '%', '--offset': -x(index) + '%' }">
          {{ value }}
        </output>
        <input type="range" aria-label="按日期查看浏览量和访客数" min="0" :max="days.length - 1" :value="index" :aria-valuetext="value"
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
.plot { display: grid; place-items: center; height: clamp(156px, 15vw, 206px); position: relative; }
.plot:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 6px; }
.gridline { position: absolute; width: 100%; border-top: 1px dashed var(--line); }
.gridline:first-child { border-top-style: solid; }
.gridline span { position: absolute; right: calc(100% + 11px); translate: 0 -50%; white-space: nowrap; }
svg, input { position: absolute; inset: 0; height: 100%; width: 100%; }
svg { overflow: visible; color: #3869e9; }
.date, i, output, .guide { position: absolute; }
.date { top: calc(100% + 12px); translate: -50% 0; }
i { translate: -50% -50%; width: 8px; height: 8px; border-radius: 50%; background: white; border: 2px solid #3869e9; }
.active { width: 11px; height: 11px; background: var(--accent); border-color: white; box-shadow: 0 0 0 5px #3971ed22; }
.visitor { border-color: var(--uv); border-radius: 2px; }
.visitor.active { background: var(--uv); border-color: white; box-shadow: 0 0 0 4px #0a80771a; }
.guide { inset-block: 0; border-left: 1px dashed #749bf6; }
output { padding: 6px 10px; border-radius: 7px; background: var(--ink); color: white; translate: var(--offset) calc(-100% - 12px); width: max-content; max-width: 100%; overflow-wrap: anywhere; }
input { margin: 0; opacity: 0; cursor: crosshair; }
@media (max-width: 520px) {
  .chart { font-size: 11px; padding-right: 14px; padding-left: 38px; }
  .chart.wide { padding-left: 48px; }
  .date:nth-of-type(even) { display: none; }
  .gridline span { right: calc(100% + 7px); }
}
</style>
