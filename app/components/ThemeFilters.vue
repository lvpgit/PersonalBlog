<template>
  <svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none" xmlns="http://www.w3.org/2000/svg">
    <defs>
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
