import assert from 'node:assert/strict'
import test from 'node:test'
import { articleResult, excerpt, highlightParts, searchWords } from '../app/utils/search.ts'

test('search treats punctuation literally, highlights the longest term and preserves case', () => {
  const words = searchWords('  C  C++ c++ \t foo.bar()  [x] <tag>  ')
  assert.deepEqual(words, ['c', 'c++', 'foo.bar()', '[x]', '<tag>'])
  const source = 'C++ Foo.Bar() foo-bar() [x] <tag>'
  const parts = highlightParts(source, words)
  assert.equal(parts.join(''), source)
  assert.deepEqual(parts.filter((_, i) => i % 2), ['C++', 'Foo.Bar()', '[x]', '<tag>'])
  assert.deepEqual(highlightParts(source, []), [source])
})

test('snippets retain code and keep the match near the start without splitting emoji', () => {
  const source = '## **设置**\n[参考](https://example.test)\n~~~java\n@Transactional\n~~~'
  assert.equal(excerpt(source, ['@transactional']), '@Transactional')
  assert.equal(excerpt('第一句。下面检查 **事务**。\n\n## 小结', ['事务']), '下面检查 事务。')
  assert.equal(excerpt('点击[查看文档](https://example.test)获取帮助。', ['文档']), '点击查看文档获取帮助。')
  const long = excerpt('前言'.repeat(18) + '😀'.repeat(14) + 'C++' + '测试'.repeat(100), ['c++'])
  assert.equal(long, '…' + '😀'.repeat(14) + 'C++' + '测试'.repeat(36) + '…')
})

test('a body hit carries just its matching term in navigation state', () => {
  const query = searchWords('Java Rollback')
  assert.equal(articleResult({ id: 'db' }, query).to, '/articles/db')
  assert.deepEqual(articleResult({ id: 'db', snippet: '~~~java\nreturn 1;\n~~~' }, query), {
    to: '/articles/db', snippet: '',
  })
  assert.deepEqual(articleResult({ id: 'db', snippet: '~~~java\nonRollback()' }, query).to, {
    path: '/articles/db', state: { findText: 'rollback' }, force: true,
  })
})
