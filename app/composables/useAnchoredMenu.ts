// 操作菜单和配色菜单都靠近触发按钮展开，底部空间不足时向上打开。
export function useAnchoredMenu() {
  const id = useId()
  const trigger = ref<HTMLButtonElement>()
  const menu = ref<HTMLElement>()

  function dismiss() {
    menu.value?.hidePopover()
  }

  function unlisten() {
    window.removeEventListener('scroll', dismiss)
    window.removeEventListener('resize', dismiss)
  }

  function place(event: Event) {
    if ((event as ToggleEvent).newState === 'closed') return unlisten()
    const panel = menu.value!
    const { top, bottom, right } = trigger.value!.getBoundingClientRect()
    const width = document.documentElement.clientWidth
    const above = innerHeight - bottom < panel.scrollHeight + 16 && top > innerHeight - bottom
    Object.assign(panel.style, {
      right: Math.max(10, Math.min(width - right, width - panel.offsetWidth - 10)) + 'px',
      top: above ? 'auto' : bottom + 4 + 'px',
      bottom: above ? innerHeight - top + 4 + 'px' : 'auto',
      maxHeight: Math.max(100, (above ? top : innerHeight - bottom) - 16) + 'px',
    })
    window.addEventListener('scroll', dismiss)
    window.addEventListener('resize', dismiss)
  }

  onBeforeUnmount(unlisten)
  return { id, trigger, menu, place, dismiss }
}
