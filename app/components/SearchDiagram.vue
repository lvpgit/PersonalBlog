<template>
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300" aria-label="笔记 01、02 包含分词，02、03 包含排序，同时命中的是 02。" role="img" fill="none">
    <defs>
      <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-21)"><rect width="5" height="5" fill="var(--pale)"/><path d="M0 0V5" stroke="var(--rule)" stroke-width="1.45"/></pattern>
      <pattern id="mesh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(21)"><rect width="5" height="5" fill="var(--pale)"/><path d="M0 0V5" stroke="var(--rule)" stroke-width="1.45"/></pattern>
      <pattern id="shared" width="3.5" height="3.5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="3.5" height="3.5" fill="var(--accent)"/><path d="M0 0V3.5" stroke="var(--rule)" stroke-width="1"/></pattern>
      <clipPath id="a-set"><circle cx="173" cy="149" r="105"/></clipPath>
    </defs>
    <g transform="translate(173 149)"><circle r="105" stroke="var(--muted)" stroke-width="1.2" fill="url(#hatch)"/><circle r="111" stroke="var(--muted)" opacity=".55" stroke-dasharray="2 4"/></g>
    <g transform="translate(307 149)"><circle r="105" stroke="var(--muted)" stroke-width="1.2" fill="url(#mesh)"/><circle r="111" stroke="var(--muted)" opacity=".55" stroke-dasharray="2 4"/></g>
    <circle cx="307" cy="149" r="105" clip-path="url(#a-set)" fill="url(#shared)"/>
    <path d="M63 149H8M417 149h55M240 31v38m0 160v41" stroke="var(--muted)"/>
    <path d="M10 149h459" stroke="var(--ink)" stroke-dasharray="1 3" opacity=".38"/>
    <g text-anchor="middle" fill="var(--accent)" font-family="Georgia,serif" font-size="25" font-style="italic">
      <circle cx="138" cy="149" r="24" fill="var(--paper)"/><circle cx="342" cy="149" r="24" fill="var(--paper)"/>
      <text x="138" y="156">01</text><text x="240" y="156" fill="var(--on-accent)">02</text><text x="342" y="156">03</text>
    </g>
    <g font-family="Songti SC, SimSun, serif" font-weight="600" fill="var(--ink)" text-anchor="middle" font-size="17">
      <text x="69" y="34">分 词</text><text x="411" y="34">排 序</text>
      <text x="240" y="290" fill="var(--accent)" font-size="15">同时命中</text>
    </g>
    <path d="M69 45l30 32M411 45l-30 32" stroke="var(--muted)"/>
    <circle cx="240" cy="69" r="3.7" fill="var(--accent)"/><circle cx="240" cy="229" r="3.7" fill="var(--accent)"/><circle cx="99" cy="77" r="3" fill="var(--accent)"/><circle cx="381" cy="77" r="3" fill="var(--accent)"/>
  </svg>
</template>
