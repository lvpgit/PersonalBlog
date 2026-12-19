export default defineNitroPlugin(nitro => {
  // 只处理动态页面。构建生成的带指纹资源沿用长期缓存。
  nitro.hooks.hook('render:response', response => {
    response.headers = { ...response.headers, 'cache-control': 'private, no-store' }
  })
})
