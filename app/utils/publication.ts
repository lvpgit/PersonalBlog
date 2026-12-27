import { articleParts, katexOptions, mermaidOptions, siteLinkPath, type ArticleImage, type Expression, type MarkdownLink, type SourcePosition } from './markdown'

interface Problem extends SourcePosition {
  label: string
  issue: string
}

interface CheckGroup {
  title: string
  passed: string
  hint?: string
  problems: Problem[]
}

// 让浏览器实际解码，外站不需要支持 HEAD 或跨域读取。
function inspectImage(src: string) {
  return new Promise<string>(resolve => {
    const image = new Image()
    image.referrerPolicy = 'no-referrer'
    const timer = window.setTimeout(() => {
      resolve('加载超时')
      image.removeAttribute('src')
    }, 5000)
    image.onload = () => { clearTimeout(timer); resolve('') }
    image.onerror = () => { clearTimeout(timer); resolve('加载失败') }
    image.src = src
  })
}

async function checkImages(images: ArticleImage[]): Promise<CheckGroup> {
  const requests = new Map<string, Promise<string>>()
  const checks = await Promise.all(images.map(async ({ src, local }) => {
    if (!src) return '缺少图片地址'
    if (local) return '本机或相对路径'
    if (!requests.has(src)) requests.set(src, inspectImage(src))
    return requests.get(src)!
  }))
  const problems: Problem[] = []
  images.forEach(({ line, alt, src }, i) => {
    const issue = checks[i]
    if (!issue) return
    const label = alt || (src.startsWith('data:') ? '内嵌图片' : src.split(/[?#]/)[0]) || '未命名图片'
    problems.push({ line, label, issue })
  })
  return {
    title: '正文图片', problems, passed: images.length ? images.length + ' 张均已加载' : '未使用图片',
    hint: images.some(image => image.local) ? '本机图片请先上传，再替换路径。' : '请确认地址或稍后重试。',
  }
}

type LinkLookup = (paths: string[]) => Promise<Record<string, string>>

const issues: Record<string, string> = {
  draft: '尚未发布', withdrawn: '文章已撤回', trash: '文章在回收站',
  hidden: '项目已隐藏', empty: '专栏暂无公开文章', missing: '目标不存在',
}

async function checkLinks(links: MarkdownLink[], siteOrigin: string, lookup: LinkLookup): Promise<CheckGroup | undefined> {
  const internal = links.flatMap(link => {
    const path = siteLinkPath(link.href, location.origin, siteOrigin)
    return path ? [{ ...link, path }] : []
  })
  if (!internal.length) return
  const paths = [...new Set(internal.map(link => link.path))]
  const states: Record<string, string> = {}
  for (let i = 0; i < paths.length; i += 100) {
    Object.assign(states, await lookup(paths.slice(i, i + 100)))
  }
  const problems: Problem[] = []
  for (const { line, range, label, path } of internal) {
    const state = states[path]!
    if (state === 'public') continue
    const issue = state === 'hidden' && path.startsWith('/articles/') ? '所属项目已隐藏' : issues[state]!
    problems.push({ line, range, label: label || path, issue })
  }
  return {
    title: '站内链接', passed: internal.length + ' 处均可访问', problems,
    hint: '访客目前无法打开以下内容。点击可定位到正文。',
  }
}

async function diagramChecker() {
  const { createMermaid, MermaidError } = await import('mermaid')
  const parser = createMermaid()
  parser.initialize(mermaidOptions)
  return async ({ source }: Expression) => {
    try {
      await parser.parse(source)
    } catch (error) {
      if (!(error instanceof MermaidError)) throw error
      let issue = '图表语法有误'
      if (error.code === 'UNSUPPORTED_DIAGRAM') issue = '无法识别图表类型'
      else if (error.code === 'LIMIT') issue = '图表超出限制'
      else if (error.shortMessage.startsWith('Unclosed')) issue = '检查括号配对'
      return { issue, offset: error.line - 1 }
    }
  }
}

async function formulaChecker() {
  const { default: katex } = await import('katex')
  return ({ source, inline }: Expression) => {
    try {
      katex.renderToString(source.trimEnd(), { ...katexOptions, displayMode: !inline })
    } catch (error) {
      if (!(error instanceof katex.ParseError)) throw error
      const message = error.rawMessage
      let issue = '公式语法有误'
      if (message.startsWith('Undefined control sequence')) issue = '无法识别命令'
      else if (message.includes("'}'") || message.includes("'\\right'")) issue = '检查括号配对'
      else if (message.startsWith('Double super')) issue = '重复上标'
      else if (message.startsWith('Double sub')) issue = '重复下标'
      return { issue, offset: source.slice(0, error.position ?? 0).split('\n').length - 1 }
    }
  }
}

async function checkExpressions(
  items: Expression[], title: string, create: typeof diagramChecker | typeof formulaChecker,
): Promise<CheckGroup | undefined> {
  if (!items.length) return
  const check = await create()
  const problems: Problem[] = []
  for (const item of items) {
    const { source, line, range, unclosed } = item
    if (unclosed || !source.trim()) {
      problems.push({ line, label: source.trim() || '空白内容', issue: unclosed ? '缺少结束标记 ' + unclosed : '未填写内容' })
      continue
    }
    const result = await check(item)
    if (!result) continue
    const label = source.split('\n')[result.offset]?.trim() || source.trim()
    problems.push({ line: line + result.offset, range, label, issue: result.issue })
  }
  return { title, problems, passed: items.length + ' 处语法正确' }
}

export async function checkPublication(body: string, siteOrigin: string, lookup: LinkLookup) {
  const { images, diagrams, formulas, links } = articleParts(body)
  const [pictures, references, chart, math] = await Promise.all([
    checkImages(images),
    checkLinks(links, siteOrigin, lookup),
    checkExpressions(diagrams, 'Mermaid 图表', diagramChecker),
    checkExpressions(formulas, '数学公式', formulaChecker),
  ])
  const groups = [pictures, references, chart, math].filter(group => group !== undefined)
  const syntaxIssues = !!(chart?.problems.length || math?.problems.length)
  return { groups, syntaxIssues, hasProblems: groups.some(group => group.problems.length > 0) }
}

export type PublicationReport = Awaited<ReturnType<typeof checkPublication>>
