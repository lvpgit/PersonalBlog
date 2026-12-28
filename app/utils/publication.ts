import {
  articleParts, internalLinks, katexOptions, locateImages, mermaidOptions, pictureReference,
  type ArticleImage, type Expression, type ImageTarget, type MarkdownLink, type SourcePosition,
} from './markdown'
import { inspectImage, pictureIssue } from './pictureChecks'
import { linkIssue, linkStates, type LinkLookup } from './references'

interface Problem extends SourcePosition {
  label: string
  issue: string
  target?: ImageTarget
  src?: string
  path?: string
}

interface CheckGroup {
  title: string
  passed: string
  hint?: string
  problems: Problem[]
}

async function checkImages(body: string, images: ArticleImage[], site: string, lookup: LinkLookup) {
  const refs = images.map(image => pictureReference(image, location.origin, site))
  const states = await linkStates(refs.filter(image => image.kind === 'upload'), lookup)
  const requests = new Map<string, Promise<string>>()
  const checks = await Promise.all(images.map(({ src }, i) => {
    const ref = refs[i]!
    const issue = pictureIssue(ref, states[ref.path])
    if (issue) return issue
    if (!requests.has(src)) requests.set(src, inspectImage(src))
    return requests.get(src)!
  }))
  if (checks.some(Boolean)) locateImages(body, images)
  const problems: Problem[] = []
  images.forEach(({ line, range, target, alt, src }, i) => {
    const issue = checks[i]
    if (!issue) return
    const path = refs[i]!.path
    problems.push({ line, range, label: alt || path || '未命名图片', issue, target, src, path })
  })
  const blocked = Object.values(states).some(state => state !== 'ready')
  return {
    title: '正文图片', problems, blocked, passed: images.length ? images.length + ' 张均已加载' : '未使用图片',
    hint: blocked ? '站内原图缺失或已回收，请先更换图片或从图片库恢复。' : '点击问题可定位到正文。替换只修改选中的这一处。',
  }
}

async function checkLinks(links: MarkdownLink[], siteOrigin: string, lookup: LinkLookup): Promise<CheckGroup | undefined> {
  const internal = internalLinks(links, location.origin, siteOrigin)
  if (!internal.length) return
  const states = await linkStates(internal, lookup)
  const problems: Problem[] = []
  for (const { line, range, label, path } of internal) {
    const issue = linkIssue(path, states[path]!)
    if (issue) problems.push({ line, range, label: label || path, issue })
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

export async function checkPublication(body: string, siteOrigin: string, linksLookup: LinkLookup, imagesLookup: LinkLookup) {
  const { images, diagrams, formulas, links } = articleParts(body)
  const [pictures, references, chart, math] = await Promise.all([
    checkImages(body, images, siteOrigin, imagesLookup),
    checkLinks(links, siteOrigin, linksLookup),
    checkExpressions(diagrams, 'Mermaid 图表', diagramChecker),
    checkExpressions(formulas, '数学公式', formulaChecker),
  ])
  const groups = [pictures, references, chart, math].filter(group => group !== undefined)
  const syntaxIssues = !!(chart?.problems.length || math?.problems.length)
  return { groups, pictures, syntaxIssues, hasProblems: groups.some(group => group.problems.length > 0) }
}

export type PublicationReport = Awaited<ReturnType<typeof checkPublication>>
