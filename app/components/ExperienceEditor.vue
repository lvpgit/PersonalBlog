<script setup lang="ts">
import { ChevronDown, ChevronUp, Plus, Trash2 } from '@lucide/vue'
import { experienceTypes, groupExperiences, type Experience, type ExperienceType } from '~/utils/portfolio'

const items = defineModel<Experience[]>({ required: true })
const groups = computed(() => groupExperiences(items.value))

const fields = {
  EDUCATION: { organization: '学校名称', title: '专业', example: '软件工程', time: '就读时间' },
  INTERNSHIP: { organization: '实习单位', title: '实习岗位', example: '后端开发实习生', time: '实习时间' },
  WORK: { organization: '公司名称', title: '工作岗位', example: '后端开发工程师', time: '工作时间' },
  UNCLASSIFIED: { organization: '公司或学校', title: '岗位或专业', example: '', time: '时间段' },
}

function focusEntry(index: number, control: 'input' | 'select') {
  nextTick(() => document.querySelector<HTMLElement>(`#experience-${index} ${control}`)?.focus())
}

function add(type: ExperienceType) {
  items.value.push({ type, period: '', title: '', organization: '', description: '' })
  focusEntry(items.value.length - 1, 'input')
}

function swap(item: Experience, neighbor: Experience) {
  const list = items.value
  const a = list.indexOf(item)
  const b = list.indexOf(neighbor)
  list[a] = neighbor
  list[b] = item
  focusEntry(b, 'select')
}
</script>

<template>
  <div class="additions">
    <button v-for="group in experienceTypes" :key="group.type" type="button" class="secondary"
      :aria-label="'添加' + group.name" :disabled="items.length >= 20" @click="add(group.type)">
      <Plus :size="16" /><span><span class="verb">添加</span>{{ group.name }}</span>
    </button>
    <small v-if="items.length >= 20">已达到 20 条经历上限</small>
  </div>
  <template v-for="group in groups" :key="group.type">
    <fieldset v-for="(item, index) in group.items" :id="'experience-' + items.indexOf(item)" :key="index">
      <legend>{{ group.name }} {{ index + 1 }}</legend>
      <div class="order">
        <button type="button" class="icon-button" :aria-label="'上移' + group.name + ' ' + (index + 1)"
          :disabled="index === 0" @click="swap(item, group.items[index - 1]!)"><ChevronUp :size="18" /></button>
        <button type="button" class="icon-button" :aria-label="'下移' + group.name + ' ' + (index + 1)"
          :disabled="index === group.items.length - 1" @click="swap(item, group.items[index + 1]!)"><ChevronDown :size="18" /></button>
        <button type="button" class="icon-button" :aria-label="'移除' + group.name + ' ' + (index + 1)"
          @click="items.splice(items.indexOf(item), 1)"><Trash2 :size="16" /></button>
      </div>
      <div class="fields">
        <label class="field">经历类型
          <select v-model="item.type" @change="focusEntry(items.indexOf(item), 'select')">
            <option v-if="item.type === 'UNCLASSIFIED'" value="UNCLASSIFIED" disabled>待分类</option>
            <option v-for="kind in experienceTypes" :key="kind.type" :value="kind.type">{{ kind.name }}</option>
          </select>
        </label>
        <label class="field">{{ fields[group.type].time }}（必填）
          <input v-model.trim="item.period" maxlength="40" required
            :placeholder="item.type === 'EDUCATION' ? '2023.09 — 2027.06（预计）' : '2026.07 — 至今'">
        </label>
        <label class="field wide">{{ fields[group.type].organization }}
          <input v-model.trim="item.organization" maxlength="80">
        </label>
        <label class="field" :class="{ wide: group.type === 'UNCLASSIFIED' }">{{ fields[group.type].title }}（必填）
          <input v-model.trim="item.title" maxlength="60" required :placeholder="fields[group.type].example">
        </label>
        <label v-if="group.type === 'EDUCATION'" class="field">学历
          <input v-model.trim="item.degree" maxlength="32" placeholder="如 本科在读">
        </label>
        <label v-else-if="group.type !== 'UNCLASSIFIED'" class="field">所在部门
          <input v-model.trim="item.department" maxlength="60" placeholder="如 数据平台组">
        </label>
        <label class="field wide">{{ item.type === 'EDUCATION' ? '在校经历' : '经历描述' }}
          <textarea v-model.trim="item.description" maxlength="320" rows="2"
            :placeholder="item.type === 'EDUCATION' ? '相关课程、项目或荣誉' : '主要职责、个人贡献与成果'" />
        </label>
      </div>
    </fieldset>
  </template>
</template>

<style scoped>
.additions { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.secondary { min-height: 38px; padding: 8px 13px; gap: 5px; color: var(--accent); }
small { color: var(--muted); }
fieldset { margin: 0; padding: 14px 0 0; border: 0; min-width: 0; position: relative; }
fieldset + fieldset { margin-top: 10px; }
legend { padding: 0; font-size: 15px; font-weight: 600; color: var(--accent); }
.order { display: flex; position: absolute; right: 0; top: -34px; }
.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 19px; }
.wide { grid-column: 1 / -1; }
@media (max-width: 520px) {
  .fields { grid-template-columns: minmax(0, 1fr); }
  .additions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .secondary { font-size: 13px; padding: 9px 0; gap: 3px; }
  .verb { display: none; }
  small { grid-column: 1 / -1; }
}
</style>
