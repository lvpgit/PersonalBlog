<script setup lang="ts">
import { markdownTable } from '~/utils/formatMarkdown'

const props = defineProps<{ selected: string }>()
const emit = defineEmits<{ close: [], insert: [value: string] }>()
const columns = ref(3)
const rows = ref(2)
const source = ref(props.selected)
const data = computed(() => source.value.trim()
  ? source.value.replace(/\r?\n$/, '').split(/\r?\n/).map(line => line.split('\t'))
  : [])
const width = computed(() => data.value.reduce((max, row) => Math.max(max, row.length), 0))

function insert() {
  emit('insert', data.value.length
    ? markdownTable(width.value, data.value.length - 1, data.value)
    : markdownTable(columns.value, rows.value))
}
</script>

<template>
  <ShowcaseDialog title="插入表格" @close="emit('close')">
    <form @submit.prevent="insert">
      <div v-if="!data.length" class="dimensions">
        <label class="field">列数<input v-model.number="columns" type="number" min="1" max="20" required></label>
        <label class="field">数据行数<input v-model.number="rows" type="number" min="1" max="100" required></label>
      </div>
      <div v-else class="sample">
        <table aria-label="表格预览">
          <thead><tr><th v-for="n in width" :key="n">{{ data[0]?.[n - 1] }}</th></tr></thead>
          <tbody>
            <tr v-for="(row, i) in data.slice(1, 4)" :key="i">
              <td v-for="n in width" :key="n">{{ row[n - 1] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <label class="field">
        粘贴表格数据
        <textarea v-model="source" rows="4" spellcheck="false" placeholder="可选，从 Excel 等表格软件粘贴，首行作为表头。" />
      </label>
      <div class="actions">
        <span role="status">
          <template v-if="data.length">识别到 {{ width }} 列、{{ data.length - 1 }} 行数据和 1 行表头</template>
          <template v-else>空表会额外生成 1 行表头</template>
        </span>
        <button type="button" class="secondary" @click="emit('close')">取消</button>
        <button class="primary" type="submit">插入</button>
      </div>
    </form>
  </ShowcaseDialog>
</template>

<style scoped>
form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 17px; }
.sample { overflow: auto; }
table { width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; white-space: nowrap; }
th, td { padding: 6px 10px; border-bottom: 1px solid var(--line); }
th { background: var(--pale); color: var(--secondary); font-weight: 500; }
.dimensions { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
textarea { tab-size: 8; }
textarea:not(:placeholder-shown) { white-space: pre; font-family: var(--mono); }
.actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: end; }
.actions span { margin-right: auto; color: var(--muted); font-size: 13px; }
@media (max-width: 520px) {
  .actions span { width: 100%; }
}
</style>
