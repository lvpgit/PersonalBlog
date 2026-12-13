<script setup lang="ts">
useHead({ title: '页面不存在' })
if (import.meta.server) setResponseStatus(404)
</script>

<template>
  <MissingItem />
</template>
