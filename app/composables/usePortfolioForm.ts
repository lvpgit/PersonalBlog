import type { PortfolioChange } from '~/utils/portfolio'

// 资料和站点设置共享版本号。其他窗口保存时，只刷新没有改动的表单。
export function usePortfolioForm<T extends object>(fields: () => T) {
  const { revision, saving, savePortfolio } = usePortfolio()
  const form = reactive(fields()) as T
  const version = ref(revision.value)
  const snapshot = ref(JSON.stringify(form))
  const dirty = computed(() => JSON.stringify(form) !== snapshot.value)
  const saved = ref(false)
  const error = ref('')

  function restore() {
    Object.assign(form, fields())
    version.value = revision.value
    snapshot.value = JSON.stringify(form)
    error.value = ''
    saved.value = false
  }

  watch(revision, () => { if (!dirty.value) restore() })
  watch(form, () => { saved.value = false; error.value = '' })

  async function save(change: PortfolioChange) {
    const submitted = JSON.stringify(form)
    error.value = await savePortfolio(change, version.value)
    if (error.value) return
    version.value = revision.value
    snapshot.value = submitted
    saved.value = !dirty.value
  }

  const locked = useUnsavedChanges(dirty)
  return { form, save, restore, saving, dirty, error, saved, locked }
}
