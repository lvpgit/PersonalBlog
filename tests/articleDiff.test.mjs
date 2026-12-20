import test from 'node:test'
import assert from 'node:assert/strict'
import { bodyChanges, changedFields } from '../app/utils/articleDiff.ts'

test('line changes retain Markdown and Chinese text with separate line numbers', () => {
  const result = bodyChanges('标题\r\n旧正文\r\n结尾', '标题\n新正文\n<img>\n结尾')
  assert.equal(result.added, 2)
  assert.equal(result.removed, 1)
  assert.deepEqual(result.blocks[0].map(({ mark, before, after, text }) => [mark, before, after, text]), [
    [' ', 1, 1, '标题'], ['-', 2, null, '旧正文'], ['+', null, 2, '新正文'],
    ['+', null, 3, '<img>'], [' ', 3, 4, '结尾'],
  ])
  assert.deepEqual(bodyChanges('x\r\ny', 'x\ny').blocks, [])
  assert.equal(bodyChanges('a', 'a\n').added, 1)
  assert.equal(bodyChanges('a', '').removed, 1)
})

test('long unchanged sections collapse and large rewrites fall back to the full texts', () => {
  const middle = '不变\n'.repeat(1500)
  const changes = bodyChanges('甲\n' + middle + '旧', '乙\n' + middle + '新')
  assert.equal(changes.blocks.length, 2)
  assert.equal(changes.blocks[1].at(-1).after, 1502)
  assert.equal(bodyChanges('旧\n'.repeat(2000), '新\n'.repeat(2000)), null)
})

test('article comparisons include changed metadata and skip identical fields', () => {
  const old = { title: '一', summary: '摘要', tags: ['Vue'] }
  const changed = changedFields(old, { ...old, title: '二', tags: ['Vue', 'Go'] }, '笔记', '项目')
  assert.deepEqual(changed.map(field => field.label), ['标题', '所属项目', '标签'])
  assert.equal(changed[2].after, 'Vue、Go')
  assert.deepEqual(changedFields(old, old, '笔记', '笔记', null, '检索入门'), [
    { label: '所属专栏', before: '', after: '检索入门' },
  ])
})
