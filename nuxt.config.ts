export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  telemetry: false,
  nitro: { compressPublicAssets: true },
  hooks: {
    // 分享封面和共享组件引用的插画只在页面实际展示时加载。
    'build:manifest'(manifest) {
      for (const asset of Object.values(manifest)) {
        if (asset.resourceType === 'image') asset.prefetch = false
        // 拆包后写作页等入口可能没有源码路径，Nuxt 无法按路由排除，留到导航时再加载。
        if (asset.isEntry) {
          asset.dynamicImports = asset.dynamicImports?.filter(id => manifest[id]?.src)
        }
      }
    },
  },
  runtimeConfig: {
    apiBase: 'http://127.0.0.1:18086',
    public: { siteUrl: '', indexable: false },
  },
  css: [
    '@fontsource-variable/noto-serif-sc/index.css',
    '@fontsource-variable/noto-sans-sc/index.css',
    '~/assets/css/theme.css',
  ],
  routeRules: { '/admin': { ssr: false }, '/admin/**': { ssr: false } },
  vite: {
    optimizeDeps: {
      include: [
        '@lucide/vue', 'markdown-it', 'highlight.js/lib/core',
        ...['java', 'typescript', 'javascript', 'sql', 'yaml', 'go', 'bash', 'json', 'python', 'css', 'xml']
          .map(language => 'highlight.js/lib/languages/' + language),
      ],
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      meta: [
        { name: 'theme-color', content: '#f6f9ff' },
        { name: 'robots', content: 'noindex, nofollow' },
      ],
    },
  },
})
