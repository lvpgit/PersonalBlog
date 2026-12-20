// 语法着色会把一个表达式拆成多个文本节点。用 Range 定位，保留代码复制和段落锚点。
export function articleMatch(prose: Element, word: string) {
  for (const block of prose.querySelectorAll('p:not(.markdown-alert-title), h1, h2, h3, h4, h5, h6, li, th, td, pre code, div.formula')) {
    let start = block.textContent.toLowerCase().indexOf(word)
    if (start < 0) continue
    let end = start + word.length
    const nodes = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
    const range = new Range()
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      const length = node.textContent!.length
      if (start >= 0 && start < length) {
        if (node.parentElement?.closest('button, .code-label')) break
        // 公式渲染会替换原来的文本节点，定位到公式本身。
        const formula = node.parentElement?.closest('.formula')
        if (formula) {
          range.selectNode(formula)
          return range
        }
        range.setStart(node, start)
      }
      if (end <= length) {
        range.setEnd(node, end)
        return range
      }
      start -= length
      end -= length
    }
  }
}
