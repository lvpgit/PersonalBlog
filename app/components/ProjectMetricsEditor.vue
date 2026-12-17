<script setup lang="ts">
import { Plus, X } from '@lucide/vue'
import type { ProjectMetric } from '~/utils/portfolio'

const metrics = defineModel<ProjectMetric[]>({ required: true })
const fields = ref<HTMLElement>()

async function add() {
  metrics.value.push({ label: '', value: '', context: '' })
  await nextTick()
  fields.value?.lastElementChild?.querySelector('input')?.focus()
}
</script>

<template>
  <div ref="fields" class="metrics">
    <div class="line">
      <span>成果指标</span>
      <button v-if="metrics.length < 3" type="button" @click="add"><Plus :size="15" />添加指标</button>
    </div>
    <p>最多 3 项。请填写实际结果，并说明测试条件或验证方式。</p>
    <fieldset v-for="(metric, i) in metrics" :key="i" :aria-label="'指标 ' + (i + 1)">
      <div class="line">
        <span>指标 {{ i + 1 }}</span>
        <button type="button" :aria-label="'移除指标 ' + (i + 1)" @click="metrics.splice(i, 1)"><X :size="17" /></button>
      </div>
      <label class="field">指标名称
        <input v-model.trim="metric.label" maxlength="24" placeholder="例如 查询耗时 P95" required>
      </label>
      <label class="field">结果
        <input v-model.trim="metric.value" maxlength="32" placeholder="数值或前后对比，含单位" required>
      </label>
      <label class="field context">验证说明
        <input v-model.trim="metric.context" maxlength="120" placeholder="例如 同一台机器、相同数据集，预热后查询 1000 次">
      </label>
    </fieldset>
  </div>
</template>

<style scoped>
.metrics { font-size: 14px; color: var(--secondary); }
.line, button { display: flex; align-items: center; gap: 5px; }
.line { justify-content: space-between; }
button { min-height: 32px; color: var(--accent); }
p { font-size: 13px; color: var(--muted); }
fieldset { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; min-width: 0; background: var(--paper); padding: 8px 14px 14px; margin: 12px 0 0; border: 1px solid var(--line); border-radius: 10px; }
fieldset .line, .context { grid-column: 1 / -1; }
fieldset button { justify-content: center; width: 32px; margin-right: -6px; color: var(--muted); }
.field { min-width: 0; }
@media (max-width: 520px) {
  fieldset { grid-template-columns: minmax(0, 1fr); }
}
</style>
