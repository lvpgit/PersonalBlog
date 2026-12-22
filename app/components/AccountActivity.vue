<script setup lang="ts">
import { CircleAlert, KeyRound, LogIn, LogOut, MonitorOff, ShieldAlert } from '@lucide/vue'
import type { FetchError } from 'ofetch'

const kinds = {
  LOGIN_SUCCESS: { name: '登录成功', icon: LogIn },
  LOGIN_FAILED: { name: '登录失败', icon: CircleAlert },
  LOGIN_LIMITED: { name: '登录失败 · 触发限流', icon: ShieldAlert },
  LOGOUT: { name: '主动退出', icon: LogOut },
  PASSWORD_CHANGED: { name: '修改密码', icon: KeyRound },
  SESSION_REVOKED: { name: '远程退出设备', icon: MonitorOff },
  OTHERS_REVOKED: { name: '退出其他设备', icon: MonitorOff },
}

interface Activity {
  id: number
  type: keyof typeof kinds
  browser: string
  os: string
  occurredAt: string
  affectedSessions: number
}

const { session } = useStudio()
const list = ref<HTMLOListElement>()
const items = ref<Activity[]>([])
const hasMore = ref(false)
const loading = ref(false)
const error = ref('')
const day = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long' })
const clock = new Intl.DateTimeFormat('zh-CN', { timeStyle: 'medium', hour12: false })
const rows = computed(() => items.value.map(item => {
  const date = new Date(item.occurredAt)
  return { ...item, ...kinds[item.type], day: day.format(date), time: clock.format(date) }
}))

async function load(more = false) {
  loading.value = true
  error.value = ''
  try {
    const page = await $fetch<{ items: Activity[], hasMore: boolean }>('/api/admin/account/activity', {
      query: more ? { before: items.value.at(-1)!.id } : undefined, retry: 0,
    })
    items.value = more ? [...items.value, ...page.items] : page.items
    hasMore.value = page.hasMore
    if (!more) list.value?.scrollTo(0, 0)
  } catch (e) {
    if ((e as FetchError).status === 401) session.value = null
    else error.value = more ? '加载失败，请重试。' : '暂时无法获取近期活动，请刷新列表重试。'
  } finally {
    loading.value = false
  }
}

onMounted(() => load())
defineExpose({ load, loading })
</script>

<template>
  <ol v-if="rows.length" ref="list" aria-label="近期活动记录" :aria-busy="loading" tabindex="0">
    <li v-for="(row, index) in rows" :key="row.id">
      <h3 v-if="row.day !== rows[index - 1]?.day">{{ row.day }}</h3>
      <div class="entry">
        <span class="symbol" :class="row.type">
          <component :is="row.icon" :size="17" :stroke-width="1.8" />
        </span>
        <div class="details">
          <strong>{{ row.name }}</strong>
          <span v-if="row.type === 'OTHERS_REVOKED'"> · {{ row.affectedSessions }} 个会话</span>
        </div>
        <time :datetime="row.occurredAt">{{ row.time }}</time>
        <p>{{ row.browser }} · {{ row.os }}</p>
      </div>
    </li>
  </ol>
  <footer>
    <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    <p v-else role="status">{{ loading ? '正在获取近期活动…' : items.length ? '已显示 ' + items.length + ' 条记录' : '近 30 天暂无活动' }}</p>
    <button v-if="hasMore" type="button" class="secondary" :disabled="loading" @click="load(true)">加载更多</button>
  </footer>
</template>

<style scoped>
ol { overflow-y: auto; overscroll-behavior: contain; padding: 0 var(--inset) 12px; list-style: none; margin: 0; }
ol:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
h3 { display: flex; align-items: center; gap: 14px; font: 600 14px/1.7 var(--serif); color: var(--secondary); padding-block: 2px 8px; }
h3::after { content: ''; height: 1px; background: var(--hairline); flex: 1; }
li + li h3 { padding-top: 19px; }
.entry { display: grid; grid-template-columns: auto 1fr auto; column-gap: 13px; padding: 11px 0; font-size: 14px; }
.symbol { grid-row: 1 / 3; width: 34px; height: 34px; display: grid; place-items: center; margin-top: 2px; border-radius: 50%; background: #f2f5fa; color: var(--secondary); }
.LOGIN_SUCCESS, .PASSWORD_CHANGED { color: var(--accent); background: var(--pale); }
.LOGIN_FAILED { color: #975508; background: #fff4df; }
.LOGIN_LIMITED { color: #af3629; background: #fcece8; }
.entry p { grid-column: 2 / -1; }
strong { font-size: 15px; font-weight: 600; }
.details span, p, time { font-size: 13px; color: var(--muted); }
time { font-variant-numeric: tabular-nums; align-self: center; }
footer { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 17px var(--inset); border-top: 1px solid var(--hairline); background: #f8fafe; }
footer button { flex-shrink: 0; }
@media (max-width: 500px) {
  .entry { column-gap: 9px; }
  .symbol { width: 30px; height: 30px; }
  strong { font-size: 14px; }
  .details span, .entry p, time { font-size: 12px; }
  footer { padding-block: 14px; }
  footer button { padding-inline: 12px; }
}
@media (max-height: 440px) {
  footer { padding-block: 8px; }
}
</style>
