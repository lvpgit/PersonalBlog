export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  telemetry: false,
  runtimeConfig: { apiBase: 'http://127.0.0.1:18086' },
  css: ['@fontsource-variable/noto-serif-sc/index.css', '~/assets/css/theme.css'],
  routeRules: { '/admin': { ssr: false }, '/admin/**': { ssr: false } },
  vite: {
    optimizeDeps: {
      include: [
        '@lucide/vue', 'markdown-it', 'highlight.js/lib/core',
        ...['java', 'typescript', 'javascript', 'sql', 'yaml', 'go', 'bash', 'json']
          .map(language => 'highlight.js/lib/languages/' + language),
      ],
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      meta: [
        { name: 'theme-color', content: '#f2f6fc' },
        { name: 'robots', content: 'noindex, nofollow' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/mark.svg' }],
    },
  },
})
