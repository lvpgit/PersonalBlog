<script setup lang="ts">
// 按原画从暗到亮的顺序取色，最后一档与各主题纸色相同。
const inks = [
  { key: 'warm', light: '#c5542d', tones: [0x221d19, 0x352c25, 0x503d2f, 0x6d5440, 0x8d6f51, 0xaf9576, 0xcdbda5, 0xe8decc, 0xfbf6ea] },
  { key: 'sage', light: '#c96a35', tones: [0x14261f, 0x1f392b, 0x2b4c3d, 0x41614e, 0x627d5f, 0x869d7d, 0xa9bb9f, 0xcad7c4, 0xe8efe3] },
  { key: 'night', light: '#ffe6bb', tones: [0x070f1b, 0x0b1623, 0x112b3d, 0x1b4057, 0x295b72, 0x48798e, 0x7aa5b6, 0x587990, 0x152332] },
]

function channel(tones: number[], shift: number) {
  return tones.map(rgb => (((rgb >> shift) & 255) / 255).toFixed(4)).join(' ')
}
</script>

<template>
  <svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <filter v-for="dye in inks" :id="'ink-' + dye.key" :key="dye.key" color-interpolation-filters="sRGB">
        <!-- 让接近白色的留白与纸色衔接，再按明度分别给山峰与水雾着色。 -->
        <feColorMatrix values=".215 .724 .073 0 0  .215 .724 .073 0 0  .215 .724 .073 0 0  0 0 0 1 0"/>
        <feComponentTransfer result="ink">
          <feFuncR type="table" :tableValues="channel(dye.tones, 16)"/>
          <feFuncG type="table" :tableValues="channel(dye.tones, 8)"/>
          <feFuncB type="table" :tableValues="channel(dye.tones, 0)"/>
        </feComponentTransfer>
        <feColorMatrix in="SourceGraphic" :values="dye.key === 'night'
          ? '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3.5 -1.75 -1.75 0 -.05'
          : '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.6 -.8 -.8 0 -.04'" result="red"/>
        <feFlood :flood-color="dye.light"/>
        <feComposite in2="red" operator="in" result="disk"/>
        <feGaussianBlur v-if="dye.key === 'night'" in="disk" stdDeviation="13" result="glow"/>
        <feMerge>
          <feMergeNode in="ink"/><feMergeNode v-if="dye.key === 'night'" in="glow"/><feMergeNode in="disk"/>
        </feMerge>
      </filter>
      <filter id="theme-stamp" color-interpolation-filters="sRGB">
        <feFlood flood-color="var(--stamp)" result="color"/>
        <feComposite in="color" in2="SourceGraphic" operator="in" result="base"/>
        <feColorMatrix in="SourceGraphic" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.13 0 0 0 -.102" result="star"/>
        <feFlood flood-color="var(--paper)"/>
        <feComposite in2="star" operator="in"/>
        <feComposite in2="base" operator="over"/>
      </filter>
    </defs>
  </svg>
</template>
