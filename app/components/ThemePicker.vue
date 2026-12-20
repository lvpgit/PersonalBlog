<script setup lang="ts">
import { Check, ChevronDown } from '@lucide/vue'
import { themes, themeKey, type Theme } from '~/data/themes'

defineProps<{ compact?: boolean }>()
const current = inject(themeKey)!
const { id, trigger, menu, place, dismiss } = useAnchoredMenu()

function choose(theme: Theme) {
  current.value = theme
  dismiss()
  trigger.value?.focus({ preventScroll: true })
}

function move(event: KeyboardEvent, index: number) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[event.key]
  if (!step) return
  event.preventDefault()
  const options = menu.value!.querySelectorAll('button')
  options[(index + step + options.length) % options.length]!.focus()
}

function leave(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !(event.currentTarget as HTMLElement).contains(event.relatedTarget)) dismiss()
}
</script>

<template>
  <div class="theme-picker" :class="{ miniature: compact }" @focusout="leave">
    <button ref="trigger" type="button" class="theme-toggle" :popovertarget="id"
      :aria-label="'切换配色，当前为' + current.name" title="切换配色">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none">
        <g transform="rotate(28 12 12)">
          <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.55" />
          <path d="M12 3a9 9 0 1 0 0 18Z" fill="currentColor" />
        </g>
      </svg>
      <span>{{ current.name }}</span><ChevronDown class="caret" :size="13" />
    </button>
    <div :id="id" ref="menu" popover="auto" class="theme-panel" role="group" aria-label="选择配色" @toggle="place">
      <button v-for="(theme, index) in themes" :key="theme.id" type="button" class="theme-choice" :data-theme="theme.id"
        :aria-pressed="current.id === theme.id" :autofocus="current.id === theme.id"
        @click="choose(theme)" @keydown="move($event, index)">
        {{ theme.name }}<Check v-if="current.id === theme.id" :size="15" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.theme-picker { flex: none; }
.theme-toggle { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; border-radius: 4px; color: var(--secondary); }
.theme-toggle:focus-visible { outline-offset: 1px; }
.theme-toggle svg:first-child { color: var(--accent); transition: transform .32s var(--ease); }
.theme-toggle:is(:hover, :has(+ :popover-open)) svg:first-child { transform: rotate(45deg); }
.theme-toggle:has(+ :popover-open) .caret { transform: rotate(180deg); }
.theme-toggle span { font: 560 14px/1.6 var(--serif); letter-spacing: .045em; }
.caret { margin-left: -3px; }
.theme-picker:not(.miniature) { margin-left: 12px; }
.miniature .theme-toggle { min-width: 32px; min-height: 38px; }
.miniature .theme-toggle:hover { background: var(--pale); }
.miniature .theme-toggle svg:first-child { width: 17px; }
.miniature :is(span, .caret) { display: none; }
.theme-panel {
  --focus: var(--accent);
  position: fixed; inset: auto; margin: 0; width: min(318px, 100vw - 20px); padding: 13px;
  border: 1px solid var(--line); border-radius: 12px; background: var(--panel); box-shadow: 0 14px 44px var(--shadow);
}
.theme-panel:popover-open { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; animation: reveal .16s var(--ease); }
@keyframes reveal { from { opacity: .5; transform: translateY(-4px); } }
.theme-choice {
  position: relative; display: flex; justify-content: space-between; align-items: flex-start; height: 86px;
  padding: 10px 11px; border-radius: 6px; overflow: hidden; isolation: isolate; background: var(--paper);
  color: var(--ink); font: 650 15px/1.3 var(--serif); letter-spacing: .08em;
}
.theme-choice::after { content: ''; position: absolute; inset: 0; border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent); border-radius: inherit; }
.theme-choice:is(:hover, :focus-visible)::after { border-color: var(--accent); }
.theme-choice:focus-visible { outline-color: var(--focus); outline-offset: 2px; }
.theme-choice[aria-pressed=true]::after { border: 2px solid var(--accent); }
.theme-choice svg { color: var(--accent); margin-top: 1px; }
/* 只在菜单打开时加载缩略图，避免进入文章就下载首页插画。 */
.theme-panel:popover-open .theme-choice::before {
  content: ''; position: absolute; inset: auto 0 0; aspect-ratio: 1983 / 793; z-index: -1;
  background: url('~/assets/landscape-small.webp') center/cover;
  filter: var(--scene); mix-blend-mode: var(--blend); transform-origin: bottom right; transition: transform .3s var(--ease);
}
@media (hover:hover) { .theme-panel:popover-open .theme-choice:hover::before { transform: scale(1.06); } }
@container (max-width: 450px) {
  .theme-picker:not(.miniature) { margin-left: 0; }
  .theme-toggle { width: 42px; }
  .theme-toggle :is(span, .caret) { display: none; }
}
@media (max-width: 1000px) {
  .miniature .theme-toggle { min-height: 44px; min-width: 42px; }
}
@media (max-width: 360px) {
  .miniature .theme-toggle { min-width: 36px; }
  .theme-picker:not(.miniature) .theme-toggle { width: 37px; }
}
@media print { .theme-picker { display: none; } }
</style>
