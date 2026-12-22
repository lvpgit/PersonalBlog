<script setup lang="ts">
import { ArrowUpRight, KeyRound, MonitorSmartphone, Save } from '@lucide/vue'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '站点设置' })
const { site, projects, featured } = usePortfolio()
const { form, save, restore, saving, dirty, error, saved, locked } = usePortfolioForm(() => ({
  ...site.value, featuredId: featured.value?.id ?? null,
}))
const account = await $fetch<{ username: string, lastLoginAt: string }>('/api/admin/account')
const lastLogin = new Date(account.lastLoginAt).toLocaleString('zh-CN', { hour12: false })
const changing = ref(false)
const showingDevices = ref(false)
const uploading = ref(false)
const mark = computed(() => form.logo || '/stamp.svg')

function submit() {
  const { featuredId, ...info } = form
  return save({ type: 'site', site: info, featuredId })
}
</script>

<template>
  <div v-if="!locked" class="settings inner">
    <DeskHeading title="站点设置">
      <template #caption>管理博客的公开信息和写作台登录账号。</template>
      <NuxtLink class="text-link" to="/">查看首页 <ArrowUpRight :size="16" /></NuxtLink>
    </DeskHeading>
    <div class="columns">
      <form @submit.prevent="submit">
        <h2 class="rule-title">网站信息</h2>
        <AssetField v-model="form.logo" v-model:uploading="uploading" :disabled="saving" label="标志" fallback="/stamp.svg" />
        <div class="pair">
          <label class="field">网站名称
            <input v-model.trim="form.name" maxlength="32" required placeholder="博客名称">
          </label>
          <label class="field">网站副标题
            <input v-model.trim="form.headline" maxlength="48" required placeholder="用于首页页眉和浏览器标题">
          </label>
        </div>
        <label class="field">网站简介
          <textarea v-model.trim="form.description" rows="3" maxlength="180" placeholder="简短介绍你在这里记录的内容。" />
          <small>用于网页描述。修改个人介绍请到「个人资料」。</small>
        </label>
        <label class="field">首页代表项目
          <select v-model="form.featuredId" :disabled="!projects.length">
            <option v-if="!projects.length" :value="null">暂无公开项目</option>
            <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
          </select>
        </label>
        <div class="actions">
          <button class="primary" type="submit" :disabled="!dirty || uploading || saving">
            <Save :size="16" />{{ saving ? '正在保存…' : '保存设置' }}
          </button>
          <button v-if="dirty" class="secondary" type="button" :disabled="uploading || saving" @click="restore">还原</button>
          <p v-if="error" class="error-text" role="alert">{{ error }}</p>
          <p v-else-if="saved" class="success" role="status">站点设置已保存</p>
        </div>
      </form>
      <aside>
        <h2 class="rule-title">站点预览</h2>
        <div class="preview">
          <div class="tab"><img :src="mark" width="16" height="16" alt=""><span>{{ form.name }} · {{ form.headline }}</span></div>
          <div class="cover">
            <strong><img :src="mark" width="31" height="31" alt=""><span>{{ form.name || '博客名称' }}</span></strong>
            <p>{{ form.description }}</p>
          </div>
        </div>
        <section class="account">
          <h2 class="rule-title">登录账号</h2>
          <dl>
            <dt>管理员</dt><dd>{{ account.username }}</dd>
            <dt>最近登录</dt><dd>{{ lastLogin }}</dd>
          </dl>
          <div class="account-actions">
            <button type="button" class="secondary" aria-haspopup="dialog" @click="showingDevices = true">
              <MonitorSmartphone :size="17" />登录设备
            </button>
            <button type="button" class="secondary" aria-haspopup="dialog" :disabled="dirty || saving || uploading" @click="changing = true">
              <KeyRound :size="16" />修改密码
            </button>
          </div>
          <small v-if="dirty">修改密码之前，请先保存或还原站点设置。</small>
        </section>
      </aside>
    </div>
    <LazyDeviceDialog v-if="showingDevices" @close="showingDevices = false" />
    <PasswordDialog v-if="changing" :username="account.username" @close="changing = false" />
  </div>
</template>

<style scoped>
.settings { padding-top: 0; }
.columns { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 8%; align-items: start; }
form, .pair { display: grid; gap: 21px; grid-template-columns: minmax(0, 1fr); }
.pair { grid-template-columns: 1fr 1fr; gap: 16px; }
.rule-title { font-size: 18px; }
.actions, .tab, strong { display: flex; align-items: center; gap: 12px; }
img { object-fit: contain; border-radius: 12%; }
.actions { flex-wrap: wrap; }
small { color: var(--muted); font-size: 13px; line-height: 1.65; }
.account small { display: block; margin-top: 7px; }
.actions { border-top: 1px solid var(--line); padding-top: 22px; }
.success { font-size: 14px; color: #156357; }
aside { min-width: 0; }
.preview { margin-top: 21px; border: 1px solid var(--line); border-radius: 16px; background: #e4edfc; padding-top: 9px; overflow: hidden; }
.tab { margin-left: 13px; width: fit-content; max-width: calc(100% - 26px); gap: 9px; padding: 7px 18px; background: #f8fbff; border-radius: 9px 9px 0 0; color: var(--secondary); font-size: 13px; }
.tab span { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.tab img, strong img { flex-shrink: 0; }
.cover { min-height: 156px; padding: 28px 24px; overflow-wrap: anywhere; background: #f8fbfe url('~/assets/landscape.webp') no-repeat right center / 50% auto; background-blend-mode: multiply; }
strong { width: 72%; gap: 10px; font: 700 24px/1.4 var(--serif); color: #172f42; }
strong span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.cover p { width: 57%; text-wrap: pretty; font: 500 15px/1.85 var(--serif); color: var(--secondary); margin-top: 14px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.account { margin-top: 37px; }
.account-actions { display: flex; flex-wrap: wrap; gap: 10px; }
dl { display: grid; grid-template-columns: auto 1fr; align-items: baseline; gap: 12px 25px; font-size: 14px; margin-block: 20px; }
dt { color: var(--muted); }
dd { overflow-wrap: anywhere; }
@media (max-width: 850px) {
  .columns { grid-template-columns: minmax(0, 1fr); gap: 35px; }
  aside { display: grid; grid-template-columns: 1fr; }
  .account { grid-row: 1; margin: 0 0 32px; }
  .cover { min-height: 175px; background-size: min(50%, 285px) auto; }
}
@media (max-width: 560px) {
  .pair { grid-template-columns: 1fr; }
  .cover { padding: 22px 18px; }
  dl { gap: 10px 14px; }
}
</style>
