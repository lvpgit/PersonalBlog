<script setup lang="ts">
import { ArrowLeft, ArrowRight, ArrowUpRight, CodeXml, Files, FileText, Layers, ListFilter, Scissors, Search } from '@lucide/vue'
import type { ArticleLink } from '~/utils/notebook'
import type { Project } from '~/utils/portfolio'
import { readingInset } from '~/utils/reading'

const props = defineProps<{ project: Project, records: ArticleLink[] }>()
const lead = computed(() => props.records.find(post => post.id === props.project.leadArticleId))
const metrics = computed(() => props.project.metrics?.filter(item => item.label && item.value) ?? [])
const stack = computed(() => props.project.stack.join(' · '))
const chapters = computed(() => {
  const p = props.project
  const measured = metrics.value.length > 0
  const outcome = { id: 'outcome', title: '项目成果', show: p.outcome || measured }
  return [
    ...(measured ? [outcome] : []),
    { id: 'progress', title: '个人贡献', show: p.note },
    { id: 'update', title: '技术难点', show: p.challenge || p.searchDemo },
    { id: 'try', title: '检索演示', show: p.searchDemo },
    { id: 'structure', title: '系统架构', show: p.architecture || p.diagram || p.searchDemo },
    ...(!measured ? [outcome] : []),
    { id: 'log', title: '开发记录', show: props.records.length },
  ].filter(item => item.show)
})
const showCode = ref(false)
const showDiagram = ref(false)
const sampleCode = `Map<String, Set<Long>> index = new HashMap<>();

void addDocument(long id, List<String> words) {
    for (String word : words) {
        index.computeIfAbsent(word, key -> new HashSet<>())
             .add(id);
    }
}`
const current = ref<string>()
const progress = ref(0)
function markChapter() {
  const distance = document.documentElement.scrollHeight - window.innerHeight
  progress.value = distance > 0 ? Math.min(100, Math.round(window.scrollY / distance * 100)) : 100
  const atEnd = window.scrollY > 0 && window.scrollY >= distance - 4
  const inset = readingInset()
  const top = (id: string) => document.getElementById(id)?.getBoundingClientRect().top ?? Infinity
  const here = chapters.value.findLast(item => top(item.id) < Math.max(inset + 48, window.innerHeight * .28))
  const target = atEnd && chapters.value.find(item => '#' + item.id === location.hash && top(item.id) >= inset)
  current.value = (target || (atEnd ? chapters.value.at(-1) : here))?.id
}

onMounted(() => {
  markChapter()
  window.addEventListener('scroll', markChapter, { passive: true })
  window.addEventListener('resize', markChapter)
  window.addEventListener('hashchange', markChapter)
})
onUnmounted(() => {
  window.removeEventListener('scroll', markChapter)
  window.removeEventListener('resize', markChapter)
  window.removeEventListener('hashchange', markChapter)
})
watch(chapters, markChapter, { flush: 'post' })
</script>

<template>
  <Showcase :title="project.name" :subtitle="project.title" :image="project.cover">
    <template #actions>
      <NuxtLink class="back" to="/projects"><ArrowLeft :size="17" />全部项目</NuxtLink>
      <slot />
    </template>
    <template v-if="project.searchDemo" #diagram>
      <SearchDiagram class="intersection" />
    </template>
    <template #kicker>
      <div class="meta">
        <span>{{ project.status }}</span>
        <span v-if="project.role">{{ project.role }}</span>
        <em v-if="project.searchDemo">示例项目</em>
      </div>
    </template>
    <template v-if="project.summary" #summary><p>{{ project.summary }}</p></template>
    <template v-if="stack || project.period" #meta>
      <div class="stack">
        <span v-if="stack">{{ stack }}</span>
        <span v-if="project.period" class="period">{{ project.period }}</span>
      </div>
    </template>
    <template v-if="project.searchDemo || project.snippet || project.repo || project.demo" #links>
      <a v-if="project.searchDemo" class="bright" href="#try"><Search :size="18" />试试检索</a>
      <a v-if="project.repo" class="text-link" :href="project.repo" target="_blank" rel="noopener noreferrer">查看源码 <ArrowUpRight :size="16" /></a>
      <a v-if="project.demo" class="text-link" :href="project.demo" target="_blank" rel="noopener noreferrer">在线演示 <ArrowUpRight :size="16" /></a>
      <button v-if="project.snippet || project.searchDemo" @click="showCode = true">
        <CodeXml :size="19" />{{ project.snippet ? '查看代码片段' : '查看示例代码' }}
      </button>
    </template>

    <ProjectLead v-if="lead" :article="lead" class="highlight" />
    <div v-if="chapters.length" class="case" :class="{ simple: chapters.length === 1 }">
      <ChapterGuide v-if="chapters.length > 1" title="项目目录" :chapters="chapters" :active="current" :progress="progress" />
      <div class="chapters">
        <section v-for="item in chapters" :id="item.id" :key="item.id">
          <h2>
            {{ item.title }}
            <small v-if="item.id === 'log' && records.length">{{ records.length }} 篇</small>
          </h2>
          <template v-if="item.id === 'try'">
            <p>哪些笔记同时包含“分词”和“排序”？换一组词，看看命中的编号怎么变。</p>
            <NeedleDemo />
          </template>
          <p v-else-if="item.id === 'progress'">{{ project.note }}</p>
          <template v-else-if="item.id === 'structure'">
            <p v-if="project.architecture">{{ project.architecture }}</p>
            <p v-else-if="project.searchDemo">保存笔记时，记录每个词出现在哪些文章里。搜索时，把各个词对应的编号列表取交集，再读正文。两条路径共用一套分词规则。</p>
            <button v-if="project.diagram" type="button" data-zoom aria-haspopup="dialog" @click="showDiagram = true">
              <img v-bind="responsiveImage(project.diagram)" :alt="project.name + ' 系统架构图'" loading="lazy">
              <span>放大查看</span>
            </button>
            <div v-else-if="project.searchDemo" class="diagram">
              <div>
                <em>写入</em><span><FileText :size="20" />原始笔记</span><i />
                <span><Scissors :size="19" />中文分词</span><i /><span><Layers :size="21" />倒排索引</span>
              </div>
              <div>
                <em>查询</em><span><Search :size="19" />关键词</span><i />
                <span><ListFilter :size="21" />编号求交</span><i /><span><Files :size="19" />命中笔记</span>
              </div>
            </div>
          </template>
          <template v-else-if="item.id === 'update'">
            <p v-if="project.challenge">{{ project.challenge }}</p>
            <template v-else>
              <h3>删掉的词，为什么还能搜到？</h3>
              <p>第一版只给新词添加文章编号。改稿时，旧词和文章之间的关系还留在索引里。我给每篇笔记保留了一份词表，更新前先移除旧关联，再写入新词。</p>
              <div class="comparison">
                <span>回归测试</span><b>从笔记 02 删去“分词”</b>
                <div>原先 <s>01、02</s> <ArrowRight :size="17" />修复后 <strong>01</strong></div>
              </div>
            </template>
          </template>
          <template v-else-if="item.id === 'outcome'">
            <dl v-if="metrics.length" class="metrics" aria-label="成果指标">
              <div v-for="(metric, i) in metrics" :key="i">
                <dt>{{ metric.label }}</dt>
                <dd>{{ metric.value }}</dd>
                <dd v-if="metric.context" class="context">{{ metric.context }}</dd>
              </div>
            </dl>
            <p v-if="project.outcome">{{ project.outcome }}</p>
          </template>
          <template v-else>
            <PostList v-if="records.length" :articles="records" :lead-id="lead?.id" terse />
          </template>
        </section>
      </div>
    </div>
    <ImageViewer v-if="showDiagram" :src="project.diagram" :alt="project.name + ' 系统架构图'" @close="showDiagram = false" />
    <ShowcaseDialog v-if="showCode && (project.snippet || project.searchDemo)"
      :title="project.snippet ? project.name + ' · 代码片段' : '写入倒排索引 · Java'" @close="showCode = false">
      <p v-if="!project.snippet">第一版用一个集合保存每个词对应的文章编号，同一篇文章重复出现时只记一次。</p>
      <pre tabindex="0"><code>{{ project.snippet || sampleCode }}</code></pre>
      <NuxtLink v-if="lead" class="text-link" :to="'/articles/' + lead.id">读代表文章 <ArrowUpRight :size="16" /></NuxtLink>
      <NuxtLink v-else-if="!project.snippet && records.some(p => p.id === 'build-a-search-engine')" class="text-link"
        to="/articles/build-a-search-engine">读完整开发记录 <ArrowUpRight :size="16" /></NuxtLink>
    </ShowcaseDialog>
  </Showcase>
</template>

<style scoped>
.intersection { width: 100%; max-width: 495px; justify-self: center; }
.meta, .stack { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 14px; overflow-wrap: anywhere; }
.meta span:first-child { display: flex; align-items: center; gap: 10px; }
.meta span:first-child::before { content: ''; height: 6px; width: 6px; border-radius: 50%; background: currentColor; }
.meta span + span::before { content: '·'; margin-right: 14px; }
.stack { color: var(--muted); font-size: 14px; margin-top: 15px; word-spacing: .25em; }
.period { font-variant-numeric: tabular-nums; word-spacing: normal; }
.stack span + span::before { display: inline-block; content: ''; width: 18px; vertical-align: middle; height: 1px; background: var(--rule); margin-right: 14px; }
.bright { background: var(--accent); color: var(--on-accent); border-radius: 4px; padding-inline: 15px; }
.bright:hover { background: var(--ink); color: var(--on-accent); }
.highlight { margin: -13px 0 34px; }
.metrics { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 18px; margin: 24px 0 16px; overflow-wrap: anywhere; }
.metrics > div + div { border-left: 1px solid var(--line); padding-left: clamp(14px, 2vw, 32px); }
.metrics dt { font-size: 14px; color: var(--secondary); }
.metrics dd { margin-top: 6px; }
.metrics dd:first-of-type { font: 560 clamp(22px, 2vw, 29px)/1.4 var(--sans); font-variant-numeric: tabular-nums; letter-spacing: -.02em; color: var(--accent); }
.metrics .context { font-size: 13px; line-height: 1.7; color: var(--muted); }
.case { display: grid; grid-template-columns: var(--guide-width) minmax(0, 1fr); column-gap: var(--guide-gap); padding-top: 45px; border-top: 1px solid var(--rule); }
.case.simple { display: block; }
.simple .chapters { max-width: 56rem; }
.chapters { counter-reset: part; overflow-wrap: anywhere; }
.chapters section + section { border-top: 1px solid var(--line); padding-top: 32px; margin-top: 38px; }
.chapters h2 { display: flex; align-items: center; gap: 15px; font-size: 23px; margin-bottom: 14px; }
.chapters h2::before { counter-increment: part; content: counter(part, decimal-leading-zero); font: 14px var(--mono); color: var(--accent); }
.chapters h2 small { color: var(--muted); font: 14px var(--sans); }
.chapters h3 { margin: 18px 0 10px; font-size: 19px; }
.chapters p { color: var(--secondary); font: 500 17px/1.95 var(--serif); white-space: pre-line; text-wrap: pretty; }
.chapters p + p { margin-top: 12px; }
.chapters [data-zoom] { margin-top: 20px; }
pre { overflow: auto; margin: 23px 0; padding: 15px; background: var(--code); color: var(--ink); border-radius: 5px; }
code { font: 15px/1.75 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
.diagram { margin-top: 22px; padding: 21px 30px; background: var(--code); border-radius: 5px; border: 1px solid var(--line); }
.diagram > div { display: grid; grid-template-columns: 60px 1fr .6fr 1fr .6fr 1fr; align-items: center; gap: 13px; padding: 12px 0; }
.diagram em { font-style: normal; color: var(--muted); font-size: 14px; letter-spacing: .08em; }
.diagram span { display: flex; gap: 12px; justify-content: center; align-items: center; font-weight: 500; }
.diagram i { height: 1px; background: var(--rule); position: relative; }
.diagram i::after { content: ''; width: 7px; height: 7px; transform: rotate(45deg); border-top: 1px solid var(--rule); border-right: 1px solid var(--rule); position: absolute; right: 1px; top: -3.5px; }
.diagram svg { color: var(--accent); }
.comparison { flex-wrap: wrap; margin: 21px 0 22px; border-radius: 5px; padding: 16px 20px; display: flex; align-items: center; color: var(--secondary); gap: 25px; background: var(--code); }
.comparison > span { font-size: 14px; color: var(--accent); }
.comparison > div { margin-left: auto; display: flex; align-items: center; gap: 13px; font-size: 15px; }
.comparison b { color: var(--ink); font-weight: 500; }
.comparison strong { font-family: var(--mono); color: var(--accent); font-size: 17px; }
@media (max-width: 1230px) {
  .case { grid-template-columns: 170px minmax(0, 1fr); gap: 5%; }
  .diagram > div { gap: 8px; grid-template-columns: 48px 1fr .5fr 1fr .5fr 1fr; }
  .diagram span { gap: 7px; }
  .comparison { gap: 15px; }
}
@media (max-width: 1000px) {
  .case { display: block; border: none; padding-top: 0; }
  .case.simple { border-top: 1px solid var(--line); padding-top: 26px; }
  .chapters p { font-size: 16px; }
}
@media (max-width: 760px) {
  .intersection { width: 100%; max-width: 420px; align-self: center; }
  .highlight { margin: -9px 0 25px; }
  .metrics { grid-auto-flow: row; margin: 16px 0; gap: 12px; }
  .metrics > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); align-items: baseline; gap: 4px 12px; }
  .metrics > div + div { border-left: 0; border-top: 1px solid var(--hairline); padding: 12px 0 0; }
  .metrics dd { margin: 0; }
  .metrics dd:first-of-type { text-align: right; font-size: 19px; }
  .metrics .context { grid-column: 1 / -1; }
  .meta, .stack { font-size: 13px; gap: 6px 11px; }
  .stack { margin-top: 10px; }
  .meta span + span::before, .stack span + span::before { margin-right: 11px; }
  code { font-size: 13px; }
  pre { margin: 15px 0; }
  .chapters h2 { font-size: 20px; margin-bottom: 10px; }
  .chapters p { font-size: 15.5px; line-height: 1.9; }
  .chapters section + section { margin-top: 26px; padding-top: 24px; }
  .chapters h3 { font-size: 17px; margin: 13px 0 8px; }
  .diagram { margin-top: 17px; padding: 10px 12px; }
  .diagram > div { grid-template-columns: 2.3em 1fr .31fr 1fr .31fr 1fr; gap: 5px; font-size: 13px; padding-block: 10px; }
  .diagram span { flex-direction: column; gap: 6px; letter-spacing: 0; white-space: nowrap; }
  .diagram em { font-size: 12px; }
  .comparison { margin: 18px 0; padding: 11px 14px; flex-wrap: wrap; gap: 7px 15px; }
  .comparison > span { font-size: 13px; }
  .comparison > b, .comparison > div { font-size: 14px; }
  .comparison > div { width: 100%; gap: 11px; }
}
@media (max-width: 370px) {
  .diagram > div { font-size: 12px; gap: 3px; }
}
</style>
