import type { SeriesDetail } from '~/utils/notebook'
import { seriesProgress } from '~/utils/reading'

export function useSeriesProgress(series: Ref<SeriesDetail | null | undefined>) {
  const progress = shallowRef<ReturnType<typeof seriesProgress>>()

  function refreshProgress() {
    progress.value = series.value ? seriesProgress(series.value) : undefined
  }

  watch(series, refreshProgress)
  onMounted(() => {
    refreshProgress()
    window.addEventListener('storage', refreshProgress)
    window.addEventListener('pageshow', refreshProgress)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('storage', refreshProgress)
    window.removeEventListener('pageshow', refreshProgress)
  })
  return { progress, refreshProgress }
}
