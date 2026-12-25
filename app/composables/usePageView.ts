const visitorKey = 'personal-blog:visitor'

// 多个标签页在首次计数确认前共用一个随机编号。确认后只保留北京时间的日期。
function dailyVisitor(day: string) {
  const saved = localStorage.getItem(visitorKey)
  if (saved === day) return
  const [date, id] = saved?.split(':') ?? []
  if (date === day && id && /^[0-9a-f]{32}$/.test(id)) return id
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  const visitor = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  localStorage.setItem(visitorKey, day + ':' + visitor)
  return visitor
}

async function sendView(path: string) {
  const day = beijingMinute(Date.now()).slice(0, 10)
  const read = () => dailyVisitor(day)
  let visitor: string | undefined
  try {
    visitor = navigator.locks ? await navigator.locks.request(visitorKey, read) : read()
  } catch {
    // 禁用本地存储时只计浏览量。
  }
  const response = await fetch('/api/views', {
    method: 'POST', keepalive: true, referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, visitor }),
  })
  // 跨午夜返回的旧请求不能覆盖新一天的编号。
  if (visitor && response.headers.get('X-Visitor-Day') === day && localStorage.getItem(visitorKey) === day + ':' + visitor) {
    localStorage.setItem(visitorKey, day)
  }
}

// 每次进入公开页面只记一次。后台标签页在首次显示时计数。
export function usePageView(read: () => string | undefined) {
  const { session } = useStudio()
  function record() {
    const path = read()?.split('?')[0]
    if (path && !session.value?.authenticated) void sendView(path).catch(() => {}) // 统计故障不影响阅读
  }

  onMounted(() => {
    if (document.hidden) document.addEventListener('visibilitychange', record, { once: true })
    else record()
  })
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', record))
}
