<script setup lang="ts">
import { ArrowUpRight, Download, Eye, FileText, Mail, Save } from '@lucide/vue'
import { splitSkills, type Profile } from '~/utils/portfolio'

definePageMeta({ layout: 'studio', middleware: 'author' })
useHead({ title: '个人资料' })
const { profile, isSample, featured } = usePortfolio()
function fields() {
  const source = isSample.value ? null : profile.value
  return {
    name: source?.name || '',
    role: source?.role || '',
    intro: source?.intro || '',
    skills: source?.skills.join('，') || '',
    bio: source?.bio || '',
    email: source?.email || '',
    github: source?.github || '',
    website: source?.website || '',
    avatar: source?.avatar || '',
    resume: source?.resume || '',
    experiences: source?.experiences.map(item => ({ ...item })) ?? [],
  }
}
const { form, save, saving, dirty, saved, error } = usePortfolioForm(fields)
const skills = computed(() => splitSkills(form.skills))
const previewName = computed(() => form.name.trim() || '你的名字')

const uploading = ref(false)
const preview = ref(false)
const updated = computed<Profile>(() => ({
  ...form,
  name: form.name.trim(),
  role: form.role.trim(),
  intro: form.intro.trim(),
  bio: form.bio.trim(),
  skills: skills.value,
}))
const hasIntro = computed(() => hasProfileIntro(updated.value))

function submit() {
  return save({ type: 'profile', profile: updated.value })
}
</script>

<template>
  <div class="inner manage">
    <div class="top">
      <h1 class="heading">个人资料</h1>
      <button class="secondary" :disabled="saving || uploading" @click="preview = true"><Eye :size="16" />访客预览</button>
    </div>
    <p class="hint">
      <template v-if="isSample">首页目前展示示例资料。首次保存后，示例会被整体替换。</template>
      <template v-else-if="!profile">首页目前展示站点信息。首次保存后会显示你的资料。</template>
      <template v-else>保存后，首页和「关于我」会同步更新。</template>
      仅填写愿意公开展示的资料。
    </p>
    <div class="columns">
      <form @submit.prevent="submit">
        <div class="pair">
          <label class="field">姓名或昵称（必填）
            <input v-model="form.name" required maxlength="32" autocomplete="off" placeholder="你想展示的名字">
          </label>
          <label class="field">职业方向
            <input v-model="form.role" maxlength="40" placeholder="如 后端开发实习">
          </label>
        </div>
        <label class="field">一句话介绍
          <input v-model="form.intro" maxlength="80" placeholder="你在做什么，关注哪些技术问题？">
        </label>
        <label class="field">核心技能
          <input v-model="form.skills" maxlength="240" placeholder="用逗号分隔，如 Java，Spring Boot，MySQL">
          <small>首页显示前四项，完整技能放在「关于我」。</small>
        </label>
        <label class="field">个人简介
          <textarea v-model="form.bio" rows="4" maxlength="1500" placeholder="介绍你的经历、做过的项目和个人贡献，支持分段。" />
        </label>
        <section>
          <h2>头像与简历</h2>
          <p>上传 PDF 后访客可下载原件。未上传时，填写个人简介、技能或经历即可生成可打印的网页版简历。</p>
        </section>
        <AssetField v-model="form.avatar" v-model:uploading="uploading" label="头像" :disabled="saving" />
        <AssetField v-model="form.resume" v-model:uploading="uploading" label="简历" pdf :disabled="saving" />
        <section>
          <h2>个人经历</h2>
          <p>每类经历可单独排序。未填写的类别不会显示在「关于我」和网页版简历中。</p>
        </section>
        <ExperienceEditor v-model="form.experiences" />
        <section>
          <h2>公开联系方式</h2>
          <p>只填愿意展示的内容。留空的项目不会出现在博客上。</p>
        </section>
        <label class="field">邮箱
          <input v-model.trim="form.email" type="email" autocomplete="off" maxlength="254" placeholder="愿意公开的邮箱地址">
        </label>
        <label class="field">GitHub 主页
          <input v-model.trim="form.github" type="url" autocomplete="off" maxlength="500" placeholder="https://github.com/…">
        </label>
        <label class="field">作品链接
          <input v-model.trim="form.website" type="url" autocomplete="off" maxlength="500" placeholder="https://…">
        </label>
        <div class="actions" :class="{ editing: dirty }">
          <button class="secondary" type="button" :disabled="saving || uploading" @click="preview = true"><Eye :size="16" />预览</button>
          <button class="primary" type="submit" :disabled="saving || uploading"><Save :size="16" />{{ saving ? '正在保存…' : '保存资料' }}</button>
          <p v-if="error" class="error-text" role="alert">{{ error }}</p>
          <p v-else-if="saved" class="success" role="status">资料已保存，<NuxtLink to="/">查看首页</NuxtLink></p>
          <small v-else-if="dirty">有未保存修改</small>
        </div>
      </form>
      <aside>
        <h2 class="rule-title">资料速览</h2>
        <div class="sample">
          <p v-if="form.role" class="role">{{ form.role }}</p>
          <h3>{{ previewName }}</h3>
          <p v-if="form.intro" class="intro">{{ form.intro }}</p>
          <p v-if="skills.length" class="stack">{{ skills.slice(0, 4).join(' · ') }}</p>
          <div v-if="hasIntro || hasProfileActions(updated)" class="links">
            <span v-if="hasIntro">个人简介 <ArrowUpRight :size="14" /></span>
            <span v-if="form.resume"><Download :size="14" />下载简历</span>
            <span v-else-if="hasWebResume(updated)"><FileText :size="14" />简历</span>
            <span v-if="form.email"><Mail :size="15" />{{ form.email }}</span>
            <span v-if="form.github">GitHub <ArrowUpRight :size="14" /></span>
            <span v-if="form.website">更多作品 <ArrowUpRight :size="14" /></span>
          </div>
        </div>
        <p v-if="featured" class="current">代表项目 · {{ featured.name }}</p>
        <div class="links">
          <NuxtLink to="/about" class="text-link">{{ profile ? '查看关于我' : '查看站点介绍' }} <ArrowUpRight :size="15" /></NuxtLink>
          <NuxtLink to="/admin/projects" class="text-link">管理项目 <ArrowUpRight :size="15" /></NuxtLink>
        </div>
      </aside>
    </div>
    <LazyVisitorPreview v-if="preview" :draft="{ profile: { ...updated, name: previewName } }" @close="preview = false" />
  </div>
</template>

<style scoped>
.manage { padding-top: clamp(35px, 4vw, 60px); }
.top, .actions { display: flex; gap: 14px; align-items: center; justify-content: space-between; }
.heading { font-size: clamp(30px, 3.2vw, 48px); }
.hint, section p, small, .current { font-size: 14px; color: var(--muted); }
.hint, section p { margin-top: 8px; }
.columns { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 7%; margin-top: 32px; align-items: start; }
form, .pair { display: grid; grid-template-columns: minmax(0, 1fr); gap: 19px; }
.pair { grid-template-columns: repeat(2, minmax(0, 1fr)); }
section, .actions { border-top: 1px solid var(--line); padding-top: 24px; margin-top: 3px; }
.actions { justify-content: flex-start; flex-wrap: wrap; }
.actions.editing { position: sticky; bottom: 0; padding-block: 14px; background: #f5f8fd; z-index: 1; }
form :deep(:is(input, select, button, textarea)) { scroll-margin-bottom: 90px; }
.success { color: #156357; font-size: 14px; }
.success a { color: var(--accent); }
h2 { font-size: 18px; font-weight: 550; }
small { font-size: 13px; }
aside { position: sticky; top: 32px; }
.sample { margin: 20px 0; padding: clamp(19px, 2.3vw, 34px); background: radial-gradient(ellipse at 100% 5%, #dae8ff, transparent 75%), #fbfcff; border: 1px solid var(--line); border-radius: 14px; }
.role, .links { color: var(--accent); font-size: 14px; }
h3 { margin: 7px 0 10px; font: 620 clamp(32px, 3vw, 48px)/1.35 var(--serif); }
.intro { font: 500 16px/1.8 var(--serif); color: var(--secondary); }
.stack { font: 14px/1.7 var(--mono); color: var(--muted); margin-top: 9px; }
.links { display: flex; align-items: center; gap: 6px 14px; flex-wrap: wrap; margin-top: 18px; }
.links span { display: flex; align-items: center; gap: 4px; overflow-wrap: anywhere; }
.current { margin-bottom: 4px; }
@media (max-width: 820px) {
  .columns { grid-template-columns: minmax(0, 1fr); gap: 36px; margin-top: 24px; }
  .hint, section p { font-size: 13px; }
  aside { position: static; }
}
@media (max-width: 520px) {
  .pair { grid-template-columns: minmax(0, 1fr); }
  .actions { gap: 8px; }
  .actions button { padding-inline: 12px; gap: 6px; }
  .text-link { font-size: 14px; gap: 5px; }
}
</style>
