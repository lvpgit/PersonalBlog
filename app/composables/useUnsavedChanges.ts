// 会话失效时先移除表单，未保存的输入仅留在当前组件，重新验证后再继续。
export function useUnsavedChanges(dirty: Ref<boolean>) {
  const { session } = useStudio()
  const locked = computed(() => !session.value?.authenticated)

  onBeforeRouteLeave(to => {
    if (!dirty.value) return
    if (locked.value && to.path === '/admin/login') return false
    return window.confirm('还有未保存的修改。确定放弃修改并离开吗？')
  })
  function beforeUnload(event: BeforeUnloadEvent) {
    if (!dirty.value) return
    event.preventDefault()
    event.returnValue = true
  }
  onMounted(() => window.addEventListener('beforeunload', beforeUnload))
  onUnmounted(() => window.removeEventListener('beforeunload', beforeUnload))
  return locked
}
