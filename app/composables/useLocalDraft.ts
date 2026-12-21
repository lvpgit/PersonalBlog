import { replaceLocalDraft, type LocalDraft } from '~/utils/localDrafts'

export function useLocalDraft(id: Ref<string>, form: LocalDraft['form'], version: Ref<number | undefined>, dirty: Ref<boolean>) {
  const localSaved = ref(false)
  const localError = ref(false)
  const locked = useUnsavedChanges(dirty, localSaved)
  let key: string | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending = Promise.resolve()

  function persist() {
    clearTimeout(timer)
    timer = undefined
    if (locked.value || (localSaved.value && dirty.value)) return pending
    const next = dirty.value
      ? { key: crypto.randomUUID(), id: id.value, version: version.value, form: { ...form }, savedAt: Date.now() }
      : undefined
    pending = pending.then(async () => {
      if (locked.value || (!key && !next)) return
      await replaceLocalDraft(key, next)
      key = next?.key
      localError.value = false
      localSaved.value = !!next && next.version === version.value && JSON.stringify(next.form) === JSON.stringify(form)
    }).catch(() => { localError.value = true })
    return pending
  }

  watch([form, version, dirty, locked], () => {
    localSaved.value = false
    if (!dirty.value || locked.value) persist()
    // 持续输入时也会落盘，保存频率最多每 250 毫秒一次。
    else timer ??= setTimeout(persist, 250)
  })

  function resume(copy: LocalDraft) {
    key = copy.key
    Object.assign(form, copy.form)
    if (!dirty.value) {
      localSaved.value = false
      persist()
    }
  }

  function hide() {
    if (document.hidden) persist()
  }
  onMounted(() => {
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', persist)
  })
  onBeforeUnmount(() => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', hide)
    window.removeEventListener('pagehide', persist)
  })
  return { localSaved, localError, locked, resume, persist }
}
