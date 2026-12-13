<script setup lang="ts">
const stage = ref<HTMLElement>()

onMounted(() => {
  const parent = stage.value
  if (!parent) return
  const enabled = window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)')
  let frame = 0
  function follow(event: PointerEvent) {
    if (!enabled.matches || frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const x = event.clientX / window.innerWidth
      const y = event.clientY / window.innerHeight
      parent!.style.setProperty('--shift-x', (x - .5) * 16 + 'px')
      parent!.style.setProperty('--shift-y', (y - .5) * 12 + 'px')
      parent!.style.setProperty('--light-x', (15 + x * 75) + '%')
      parent!.style.setProperty('--light-y', (12 + y * 78) + '%')
    })
  }
  window.addEventListener('pointermove', follow, { passive: true })
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove', follow)
  })
})
</script>

<template>
  <div ref="stage" class="ribbon" aria-hidden="true">
    <div class="object">
      <img src="/ribbon.png" width="1254" height="1254" fetchpriority="high" alt="">
      <div class="glint" />
    </div>
  </div>
</template>

<style scoped>
.ribbon { pointer-events: none; user-select: none; isolation: isolate; }
.ribbon::before, .ribbon::after { content: ''; position: absolute; z-index: -1; }
.ribbon::before {
  inset: -5% -6% 1%;
  background:
    radial-gradient(ellipse 20% 19% at 49% 43%, #fff9f5df, transparent),
    radial-gradient(ellipse 27% 19% at 67% 71%, #f8e6ffae, transparent),
    radial-gradient(ellipse 52% 48% at 49% 49%, #bbd3fd8c, transparent);
}
.ribbon::after {
  width: 97%; left: 10%; bottom: -3%; height: 17%; border-radius: 50%; filter: blur(8px);
  background:
    radial-gradient(ellipse 26% 14% at 61% 58%, #fffbe5 4%, #ffd9c7cf 32%, transparent 99%),
    radial-gradient(ellipse 36% 32% at 32% 44%, #b1ecff8c, transparent 90%),
    radial-gradient(ellipse 50% 34% at 50% 60%, #849ef068, transparent);
}
.object { position: absolute; inset: 0; }
.object img { width: 100%; height: 100%; }
.glint {
  position: absolute; inset: 0; mix-blend-mode: screen;
  mask: url('/ribbon.png') center / 100% 100% no-repeat;
  background: radial-gradient(ellipse 17% 15% at var(--light-x, 55%) var(--light-y, 46%), #fff9df88, transparent);
}
@media (prefers-reduced-motion: no-preference) {
  .object { transform: translate3d(var(--shift-x, 0), var(--shift-y, 0), 0); transition: transform 1.15s ease-out; }
  .glint { animation: glimmer 7s ease-in-out infinite alternate; }
  @keyframes glimmer { from { opacity: .13; } to { opacity: .8; } }
}
</style>
