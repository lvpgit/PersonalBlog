import type { InjectionKey } from 'vue'
import { themeKey } from '~/data/themes'
import { katexOptions, mermaidOptions } from '~/utils/markdown'

export const typesettingKey: InjectionKey<() => Promise<unknown> | undefined> = Symbol('typesetting')

async function formulas(nodes: HTMLElement[]) {
  const [{ default: katex }] = await Promise.all([import('katex'), import('katex/dist/katex.min.css')])
  for (const node of nodes) {
    const source = node.textContent
    try {
      katex.render(source, node, { ...katexOptions, displayMode: node.tagName === 'DIV' })
    } catch {
      node.textContent = source
      node.classList.add('invalid')
      node.title = '公式语法有误，已显示原文'
    }
  }
  await document.fonts.ready
}

async function diagram(source: string, root: HTMLElement, dark: boolean) {
  const { createMermaid } = await import('mermaid')
  const palette = getComputedStyle(root)
  const color = (name: string) => palette.getPropertyValue('--' + name).trim()
  const ink = color('ink')
  const accent = color('accent')
  const fill = color('pale')
  const renderer = createMermaid()
  renderer.initialize({
    ...mermaidOptions, theme: dark ? 'dark' : 'base',
    fontFamily: 'Microsoft YaHei, PingFang SC, sans-serif',
    themeVariables: {
      primaryColor: fill, primaryBorderColor: accent, primaryTextColor: ink, lineColor: accent,
      mainBkg: fill, nodeBorder: accent, textColor: ink, edgeLabelBackground: color('paper'),
      actorBkg: fill, actorBorder: accent, actorTextColor: ink, signalColor: accent, signalTextColor: ink,
    },
  })
  const { svg, width } = await renderer.render('diagram', source)
  // 以图片展示，不把图中的链接、样式或事件插入文章的 DOM。
  return { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), width: Math.ceil(width) }
}

export function useTypesetting(prose: Ref<HTMLElement | undefined>, html: Ref<string>) {
  let pending: Promise<unknown> | undefined
  provide(typesettingKey, () => pending)
  if (import.meta.server) return

  const theme = inject(themeKey, null)
  let charts = new Map<string, ReturnType<typeof diagram>>()

  watch([prose, html, () => theme?.value.id], ([root, , mode], [, , previousMode], onCleanup) => {
    if (!root) return
    const jobs: Promise<void>[] = []
    const math = [...root.querySelectorAll<HTMLElement>('.formula:not(:has(.katex))')]
    if (math.length) jobs.push(formulas(math))

    // 分屏输入会重建正文。只复用上次预览里没改过的图，切换配色后重新绘制。
    const previous = mode === previousMode ? charts : undefined
    charts = new Map()
    let stale = false
    onCleanup(() => { stale = true })
    for (const figure of root.querySelectorAll<HTMLElement>('.diagram')) {
      const source = figure.querySelector('code')!.textContent
      const drawing = charts.get(source) ?? previous?.get(source) ?? diagram(source, root, mode === 'night')
      charts.set(source, drawing)
      jobs.push(drawing.then(async ({ src, width }) => {
        if (stale) return
        const image = figure.querySelector('img')!
        image.alt = source.match(/^\s*accTitle:\s*(.+)$/mi)?.[1] || 'Mermaid 图表'
        image.width = width
        image.src = src
        await image.decode()
        figure.classList.add('ready')
      }).catch(error => {
        if (stale) return
        const line = error.line ? ' · 第 ' + error.line + ' 行' : ''
        figure.querySelector('figcaption span')!.textContent = '图表未能绘制' + line
        figure.classList.add('invalid')
      }))
    }
    pending = jobs.length ? Promise.allSettled(jobs) : undefined
  }, { flush: 'post' })
}
