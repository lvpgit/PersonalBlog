import { hasInjectionContext } from 'vue'
import { previewProfile } from '~/utils/visitorPreview'
import type { FetchError } from 'ofetch'
import { groupExperiences, type Portfolio, type PortfolioChange } from '~/utils/portfolio'

export function usePortfolio() {
  const app = useNuxtApp()
  const { send, managed, session } = useStudio()
  const data = useState<Portfolio>('portfolio')
  const site = computed(() => data.value.site)
  const projects = computed(() => data.value.projects)
  const series = computed(() => data.value.series)
  const statsEnabled = computed(() => data.value.statsEnabled)
  const projectById = (id?: string | null) => projects.value.find(item => item.id === id)
  const managedById = (id?: string | null) => managed.value.find(item => item.id === id)
  const featured = computed(() => projectById(data.value.featuredId))
  const selected = computed(() => {
    const first = featured.value
    return first ? [first, ...projects.value.filter(p => p.id !== first.id)].slice(0, 3) : projects.value.slice(0, 3)
  })
  const preview = hasInjectionContext() ? inject(previewProfile, null) : null
  const profile = computed(() => preview?.value ?? data.value.profile ?? data.value.sampleProfile ?? null)
  const isSample = computed(() => !preview?.value && !!data.value.sampleProfile)
  const identity = computed(() => profile.value ?? {
    name: site.value.name, role: site.value.headline, intro: site.value.description,
  })
  const revision = computed(() => data.value.revision)
  const saving = ref(false)

  function acceptPrivate(result: Portfolio) {
    if (!session.value?.authenticated) return
    managed.value = result.projects
    data.value = { ...result, projects: result.projects.filter(project => !project.hidden) }
  }

  async function refreshPortfolio(author = false) {
    if (author) acceptPrivate(await $fetch<Portfolio>('/api/admin/portfolio'))
    else data.value = await $fetch<Portfolio>(usePublicApi('portfolio'))
  }

  async function savePortfolio(change: PortfolioChange, version = revision.value) {
    saving.value = true
    try {
      if (change.type === 'delete') {
        acceptPrivate(await send<Portfolio>('admin/projects/' + change.id + '?revision=' + version, undefined, 'DELETE'))
      } else {
        const { type, ...fields } = change
        const path = { site: 'site', profile: 'profile', project: 'projects', order: 'projects/order' }[type]
        acceptPrivate(await send<Portfolio>('admin/' + path, { ...fields, revision: version }))
      }
      app.$notify('portfolio')
      return ''
    } catch (error) {
      const status = (error as FetchError).status
      if (change.type === 'project' && ((status === 409 && change.publishedCount != null) || (status === 400 && change.project.leadArticleId))) {
        await refreshNuxtData(['studio-projects/counts', 'studio-project-records'])
      }
      return saveMessage(error)
    } finally {
      saving.value = false
    }
  }

  return { site, statsEnabled, series, projects, projectById, managed, managedById, profile, identity, isSample, featured, selected, revision, savePortfolio, refreshPortfolio, saving }
}

export function useResume() {
  const { profile, identity, isSample, selected } = usePortfolio()
  const groups = computed(() => groupExperiences(profile.value?.experiences ?? []))
  return { profile, identity, isSample, selected, groups }
}
