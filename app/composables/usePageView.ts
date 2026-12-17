// 每次进入公开页面只记一次。后台标签页在首次显示时计数。
export function usePageView(read: () => string | undefined) {
  function record() {
    const path = read()?.split('?')[0]
    if (!path) return
    void fetch('/api/views', {
      method: 'POST', keepalive: true, referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    }).catch(() => {}) // 统计服务不可用时不影响阅读
  }

  onMounted(() => {
    if (document.hidden) document.addEventListener('visibilitychange', record, { once: true })
    else record()
  })
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', record))
}
