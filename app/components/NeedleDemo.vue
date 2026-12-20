<script setup lang="ts">
import { CornerDownLeft, FileText, Search } from '@lucide/vue'

const index = new Map([['中文', [1]], ['分词', [1, 2]], ['排序', [2, 3]]])
const titles = ['中文分词', '分词与排序', '排序方法']
const input = ref('分词 排序')
const query = ref(input.value)
const rows = computed(() => [...new Set(query.value.trim().split(/[\s,，、]+/).filter(Boolean))]
  .map(word => ({ word, ids: index.get(word) ?? [] })))
const valid = computed(() => rows.value.length > 0 && rows.value.length <= 2 && rows.value.every(row => row.ids.length))
const matches = computed(() => rows.value[0]?.ids.filter(id => rows.value.every(row => row.ids.includes(id))) ?? [])
const single = computed(() => rows.value.length === 1)

function search(value: string) { query.value = input.value = value }
</script>

<template>
  <div class="lab">
    <form class="query" @submit.prevent="search(input)">
      <div class="queryline">
        <Search :size="20" />
        <input v-model="input" maxlength="32" aria-label="输入搜索词" spellcheck="false" autocomplete="off">
        <button id="run" aria-label="检索"><CornerDownLeft :size="18" /></button>
      </div>
      <div class="options">
        <span>试一试</span>
        <button v-for="option in ['中文 分词', '分词 排序', '排序']" :key="option" type="button"
          @click="search(option)">{{ option }}</button>
      </div>
    </form>
    <div id="flow" aria-live="polite" aria-atomic="true">
      <div v-if="valid" class="trip" :class="{ single }">
        <div>
          <h4>关键词</h4>
          <div v-for="row in rows" :key="row.word" class="token">{{ row.word }}</div>
        </div>
        <div>
          <h4>文章编号</h4>
          <div v-for="row in rows" :key="row.word" class="ids">
            <span v-for="id in row.ids" :key="id" :class="{ hit: matches.includes(id) }">0{{ id }}</span>
          </div>
        </div>
        <svg class="connection" aria-hidden="true" viewBox="0 0 180 84" preserveAspectRatio="none" fill="none">
          <g stroke="var(--muted)" stroke-width="1.4">
            <path :d="single ? 'M1 42H169' : 'M1 17C80 17 58 42 115 42H169 M1 67C80 67 58 42 115 42'" />
            <path d="M162 35L170 42L162 49" />
          </g>
          <circle cx="111" cy="42" r="4.8" fill="var(--accent)" stroke="var(--paper)" stroke-width="2" />
        </svg>
        <div>
          <h4>{{ single ? '查询结果' : '同时命中' }}</h4>
          <div class="answer">
            <FileText v-if="matches.length" :size="42" :stroke-width="1.2" fill="var(--pale)" />
            <div v-if="matches.length">
              <strong>笔记 0{{ matches.join('、0') }}</strong>
              <small>{{ matches.length === 1 ? titles[matches[0]! - 1] : '共 ' + matches.length + ' 篇' }}</small>
            </div>
            <div v-else><strong>没有结果</strong><small>没有共同编号</small></div>
          </div>
        </div>
      </div>
      <p v-else class="try-again">这三篇示例笔记只收录了“中文”“分词”“排序”。选一到两个词，用空格分开试试。</p>
    </div>
  </div>
</template>

<style scoped>
.lab { margin-top: 22px; border: 1px solid var(--line); border-radius: 6px; background: var(--code); overflow: hidden; }
.query { display: flex; align-items: center; gap: 29px; padding: 24px 30px 21px; }
.queryline { display: flex; align-items: center; flex: 1; gap: 14px; padding: 0 10px 0 17px; min-width: 0; height: 49px; background: var(--panel); border-radius: 9px; color: var(--accent); border: 1px solid var(--rule); box-shadow: 0 4px 16px #18394808; }
.queryline:focus-within { border-color: var(--accent); }
.queryline input { flex: 1; min-width: 0; color: var(--ink); outline: 0; border: 0; background: none; font-size: 17px; word-spacing: .6em; }
#run { color: var(--muted); padding: 8px; }
.options { display: flex; flex-wrap: wrap; align-items: center; gap: 18px; font-size: 14px; color: var(--muted); }
.options button { color: var(--accent); height: 36px; white-space: nowrap; }
.options button:hover { text-decoration: underline; text-underline-offset: 5px; }
#flow { background: radial-gradient(color-mix(in srgb, var(--accent) 13%, transparent) .8px, transparent 1px) center/15px 15px; position: relative; border-top: 1px solid var(--line); }
.trip { display: grid; grid-template-columns: 1fr 1.35fr 1.3fr; min-height: 164px; padding: 21px 5.3% 25px; position: relative; align-items: start; }
.trip > div { display: grid; align-content: space-between; gap: 8px; position: relative; }
.trip h4 { font-weight: 400; font-size: 13px; color: var(--muted); margin: 0 0 2px; letter-spacing: .05em; }
.trip .token, .trip .ids { display: flex; align-items: center; gap: 10px; height: 37px; }
.token { color: var(--ink); font-weight: 600; font-size: 17px; }
.token::after { content: ""; display: block; height: 1px; background: var(--rule); width: clamp(32px, 5vw, 66px); margin-left: 7px; }
.token::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }
.ids span { position: relative; display: inline-grid; place-content: center; width: 40px; height: 29px; border: 1px solid var(--rule); background: var(--paper); color: var(--muted); font: 15px var(--mono); border-radius: 6px; }
.ids span.hit { border-color: var(--accent); background: var(--pale); color: var(--accent); font-weight: 600; }
.connection { position: absolute; top: 55px; left: 46%; width: 15%; height: 81px; overflow: visible; }
.trip .answer { height: 82px; display: flex; align-items: center; gap: 13px; }
.answer > svg { color: var(--accent); flex: none; }
.answer strong { font: 600 20px/1.5 var(--sans); letter-spacing: 0; }
.answer small { display: block; color: var(--secondary); font: 14px/1.7 var(--sans); margin-top: 2px; }
.trip.single .answer { height: 39px; }
.trip.single .connection { height: 38px; }
.trip.single { min-height: 115px; }
#flow .try-again { padding: 24px 30px; color: var(--secondary); font-size: 15px; }
@media (max-width: 1230px) {
  .options { gap: 12px; }
  .query { gap: 19px; padding-inline: 24px; }
  .connection { width: 13%; left: 48%; }
}
@media (max-width: 700px) {
  .lab { margin-top: 16px; border-radius: 12px; }
  .query { display: block; padding: 16px 15px 5px; }
  .queryline { flex: none; height: 43px; gap: 11px; padding: 0 6px 0 12px; }
  .queryline input { font-size: 16px; }
  .options { gap: 14px; font-size: 13px; margin-top: 6px; }
  .trip { min-height: 140px; padding: 15px 14px 17px; grid-template-columns: .78fr 1.45fr 1.02fr; }
  .trip h4 { font-size: 12px; letter-spacing: 0; margin-bottom: 0; }
  .trip > div { gap: 4px; }
  .trip .token, .trip .ids { font-size: 14px; gap: 5px; height: 35px; }
  .token::before { width: 4px; height: 4px; }
  .token::after { display: none; }
  .ids span { width: 29px; font-size: 13px; height: 25px; border-radius: 5px; }
  .trip .connection { top: 37px; left: 49%; width: 17%; height: 77px; }
  .trip.single .connection { top: 38px; height: 37px; }
  .trip .answer { gap: 0; height: 75px; }
  .trip .answer > svg { display: none; }
  .answer strong { font-size: 16px; }
  .answer small { font-size: 12px; line-height: 1.5; }
  #flow .try-again { font-size: 14px; padding: 19px; }
}
@media (max-width: 370px) {
  .trip .connection { width: 12%; left: 53%; }
  .answer strong { font-size: 14px; }
  .options { font-size: 12px; gap: 11px; }
  .ids span { width: 25px; }
}
</style>
