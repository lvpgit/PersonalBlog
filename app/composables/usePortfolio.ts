import { sampleProfile, type Portfolio, type PortfolioChange } from '~/utils/portfolio'

export function usePortfolio() {
  const app = useNuxtApp()
  const { send } = useStudio()
  const data = useState<Portfolio>('portfolio')
  const projects = computed(() => data.value.projects)
  const projectById = (id?: string | null) => projects.value.find(item => item.id === id)
  const featured = computed(() => projectById(data.value.featuredId))
  const profile = computed(() => data.value.profile || sampleProfile)
  const isSample = computed(() => !data.value.profile)
  const revision = computed(() => data.value.revision)
  const saving = ref(false)

  async function refreshPortfolio() {
    data.value = await $fetch<Portfolio>('/api/portfolio')
  }

  async function savePortfolio(change: PortfolioChange, version = revision.value) {
    saving.value = true
    try {
      const { type, ...fields } = change
      const path = type === 'project' ? 'admin/projects' : 'admin/profile'
      data.value = await send<Portfolio>(path, { ...fields, revision: version })
      app.$notify('portfolio')
      return ''
    } catch (error) {
      return saveMessage(error)
    } finally {
      saving.value = false
    }
  }

  return { projects, projectById, profile, isSample, featured, revision, savePortfolio, refreshPortfolio, saving }
}
