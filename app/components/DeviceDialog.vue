<script setup lang="ts">
import { Monitor, RefreshCw, Smartphone, Tablet, X } from '@lucide/vue'
import type { FetchError } from 'ofetch'
import AccountActivity from './AccountActivity.vue'

interface Device {
  id: string
  browser: string | null
  os: string | null
  loginAt: string | null
  lastActiveAt: string
  current: boolean
}

const emit = defineEmits<{ close: [] }>()
const { session, send } = useStudio()
const dialog = ref<HTMLDialogElement>()
const tabs = ['登录设备', '近期活动']
const active = ref(0)
const activity = useTemplateRef('activity')
const devices = ref<Device[]>([])
const loading = ref(false)
const pending = ref<Device | 'others'>()
const revoking = ref(false)
const error = ref('')
const notice = ref('')
const others = computed(() => devices.value.filter(device => !device.current))
const name = (device: Device) => device.browser ? device.browser + ' · ' + device.os : '设备信息未知'
const time = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false })

function selectTab(index: number) {
  if (active.value === index) return
  active.value = index
  document.getElementById('devices-tab-' + index)?.focus()
  if (index === 0 && !loading.value) load()
}

async function load() {
  loading.value = true
  error.value = ''
  notice.value = ''
  try {
    devices.value = await $fetch<Device[]>('/api/admin/account/sessions', { retry: 0 })
  } catch (e) {
    if ((e as FetchError).status === 401) session.value = null
    else error.value = '暂时无法获取登录设备，请刷新列表重试。'
  } finally {
    loading.value = false
  }
}

async function revoke() {
  const target = pending.value!
  revoking.value = true
  error.value = ''
  notice.value = ''
  try {
    await send('admin/account/sessions/' + (target === 'others' ? 'others' : target.id), undefined, 'DELETE')
    devices.value = devices.value.filter(device => target === 'others' ? device.current : device.id !== target.id)
    notice.value = target === 'others' ? '其他设备已退出' : '已退出 ' + name(target)
  } catch {
    error.value = '退出未成功，请刷新列表后重试。'
  } finally {
    revoking.value = false
    pending.value = undefined
  }
}

onMounted(() => {
  dialog.value!.showModal()
  load()
})
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" class="devices" :aria-labelledby="'devices-tab-' + active"
    :aria-describedby="active === 0 ? 'devices-note' : 'activity-note'" @cancel.prevent="emit('close')">
    <header>
      <div class="tabs" role="tablist" aria-label="设备与活动"
        @keydown.left.prevent="selectTab(1 - active)" @keydown.right.prevent="selectTab(1 - active)"
        @keydown.home.prevent="selectTab(0)" @keydown.end.prevent="selectTab(1)">
        <button v-for="(label, index) in tabs" :id="'devices-tab-' + index" :key="label" type="button" role="tab"
          :aria-selected="active === index" :aria-controls="'devices-panel-' + index" :tabindex="active === index ? 0 : -1"
          @click="selectTab(index)">{{ label }}</button>
      </div>
      <button class="icon-button" type="button" aria-label="刷新列表" title="刷新列表"
        :disabled="active === 0 ? loading : activity?.loading" @click="active === 0 ? load() : activity?.load()">
        <RefreshCw :size="17" />
      </button>
      <button class="icon-button" type="button" aria-label="关闭" autofocus @click="emit('close')"><X :size="19" /></button>
    </header>
    <div v-show="active === 0" id="devices-panel-0" role="tabpanel" aria-labelledby="devices-tab-0">
      <p id="devices-note">同一浏览器的多个标签页合并显示。</p>
      <ul v-if="devices.length" :aria-busy="loading">
        <li v-for="device in devices" :key="device.id">
          <div class="symbol" :class="{ here: device.current }">
            <component :is="device.os === 'iPadOS' ? Tablet : ['Android', 'iOS'].includes(device.os ?? '') ? Smartphone : Monitor"
              :size="21" :stroke-width="1.7" />
          </div>
          <div class="details">
            <h3>{{ name(device) }} <span v-if="device.current">当前设备</span></h3>
            <dl>
              <dt>登录时间</dt>
              <dd><time v-if="device.loginAt" :datetime="device.loginAt">{{ time(device.loginAt) }}</time><template v-else>暂无记录</template></dd>
              <dt>最近活动</dt>
              <dd><time :datetime="device.lastActiveAt">{{ time(device.lastActiveAt) }}</time></dd>
            </dl>
          </div>
          <button v-if="!device.current" type="button" class="remove" :aria-label="'退出 ' + name(device)" :disabled="loading" @click="pending = device">
            退出
          </button>
        </li>
      </ul>
      <footer>
        <p v-if="error" class="error-text" role="alert">{{ error }}</p>
        <p v-else role="status">{{ loading ? '正在获取登录设备…' : notice || (others.length ? '共 ' + devices.length + ' 个登录会话' : '仅当前设备已登录') }}</p>
        <button v-if="others.length" class="secondary" type="button" :disabled="loading" @click="pending = 'others'">退出其他设备</button>
      </footer>
    </div>
    <div v-show="active === 1" id="devices-panel-1" role="tabpanel" aria-labelledby="devices-tab-1">
      <p id="activity-note">近 30 天的记录，显示发起操作的设备。</p>
      <AccountActivity v-if="active === 1" ref="activity" />
    </div>
  </dialog>
  <ConfirmAction v-if="pending" :action="pending === 'others' ? '退出其他设备' : '退出此设备'"
    :name="pending === 'others' ? '其他 ' + others.length + ' 个登录会话' : name(pending)" :busy="revoking" danger
    @cancel="pending = undefined" @confirm="revoke">
    <template v-if="pending !== 'others' && pending.loginAt">登录时间为 {{ time(pending.loginAt) }}。<br></template>
    当前浏览器将保持登录。{{ pending === 'others' ? '其他设备' : '该设备' }}再次使用写作台时需要重新登录。
  </ConfirmAction>
</template>

<style scoped>
.devices { width: min(530px, 100% - 28px); max-width: none; max-height: min(720px, 100dvh - 40px); padding: 0; border: 1px solid var(--hairline); border-radius: 18px; color: var(--ink); box-shadow: 0 24px 80px #12345b24; --inset: clamp(19px, 4vw, 32px); }
.devices[open] { display: flex; flex-direction: column; }
.devices::backdrop { background: #152f5840; backdrop-filter: blur(5px); }
header, footer, h3 { display: flex; align-items: center; }
header { padding: calc(var(--inset) - 4px) calc(var(--inset) - 11px) 0 var(--inset); }
.tabs { flex: 1; display: flex; gap: 24px; }
.tabs button { font: 650 23px/1.4 var(--serif); color: var(--muted); padding: 5px 0 9px; border-bottom: 2px solid transparent; white-space: nowrap; }
.tabs button[aria-selected="true"] { color: var(--ink); border-color: var(--accent); }
[role="tabpanel"] { display: flex; flex-direction: column; min-height: 0; }
p { font-size: 14px; color: var(--muted); }
[role="tabpanel"] > p { padding: 15px var(--inset) 19px; }
ul { overflow-y: auto; overscroll-behavior: contain; padding: 0 var(--inset); list-style: none; margin: 0; }
li { display: flex; gap: 15px; border-top: 1px solid var(--hairline); padding: 20px 0; }
.symbol { width: 42px; height: 42px; flex-shrink: 0; display: grid; place-items: center; border-radius: 50%; background: #f2f5fa; color: var(--secondary); }
.here { background: var(--pale); color: var(--accent); }
.details { flex: 1; min-width: 0; }
h3 { flex-wrap: wrap; gap: 4px 10px; font-size: 16px; font-weight: 600; line-height: 1.6; }
h3 span { font-size: 12px; font-weight: 500; color: var(--accent); white-space: nowrap; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; margin-top: 5px; color: var(--muted); font-size: 13px; line-height: 1.65; }
dd { margin: 0; color: var(--secondary); font-variant-numeric: tabular-nums; }
.remove { align-self: center; min-width: 48px; min-height: 42px; color: var(--secondary); font-size: 14px; margin-right: -8px; }
.remove:hover { color: #b73026; }
footer { justify-content: space-between; gap: 10px; padding: 17px var(--inset); border-top: 1px solid var(--hairline); background: #f8fafe; }
footer button { flex-shrink: 0; }
@media (max-width: 500px) {
  .tabs { gap: 18px; }
  .tabs button { font-size: 20px; }
  [role="tabpanel"] > p { padding-block: 13px 16px; font-size: 13px; }
  li { gap: 11px; padding: 17px 0; position: relative; }
  .symbol { height: 34px; width: 34px; }
  h3 { font-size: 15px; }
  h3:not(:has(span)) { padding-right: 42px; }
  dl { gap: 3px 9px; font-size: 12px; }
  .remove { position: absolute; top: 8px; right: 0; }
  footer { flex-wrap: wrap; padding-block: 14px; }
  footer p { font-size: 13px; }
  footer button { padding-inline: 12px; }
}
@media (max-width: 360px) {
  .tabs { gap: 14px; }
  .tabs button { font-size: 18px; }
  header .icon-button { width: 38px; }
}
@media (max-height: 440px) {
  .devices { --inset: 20px; max-height: calc(100dvh - 18px); }
  header { padding-block: 4px; }
  .tabs button { font-size: 18px; }
  [role="tabpanel"] > p { display: none; }
  li { padding-block: 12px; }
  footer { padding-block: 8px; }
}
</style>
