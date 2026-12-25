// 真正发布由后端负责。只在页面展示的预约到期后再核对状态。
export function usePublicationRefresh(due: () => number | undefined, refresh: () => void) {
  watch(due, (time, _, onCleanup) => {
    if (!time) return
    const timer = window.setInterval(() => {
      if (!document.hidden && Date.now() >= time) refresh()
    }, 10_000)
    onCleanup(() => window.clearInterval(timer))
  }, { immediate: true })
}
