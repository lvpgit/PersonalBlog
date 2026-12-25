import assert from 'node:assert/strict'
import test from 'node:test'
import { compactDate, localDate, readMinutes } from '../app/utils/notebook.ts'
import { studioDestination } from '../app/utils/studio.ts'
import { previewArticle } from '../app/utils/visitorPreview.ts'

test('dates and reading time use the same format throughout the blog', () => {
  assert.equal(localDate(new Date(2026, 0, 3)), '2026-01-03')
  assert.equal(compactDate('2026-01-03'), '01.03')
  assert.equal(readMinutes('测试'), 1)
  assert.equal(readMinutes('字'.repeat(321)), 2)
})

test('visitor previews place edits last on their original day and never link to the old copy', () => {
  const original = { id: 'a', title: '发布稿', date: '2026-02-03' }
  const sameDay = { id: 'b', date: original.date }
  const newer = { id: 'c', date: '2026-02-04' }
  const draft = { ...original, title: '修改稿' }
  const preview = previewArticle(draft, [original, sameDay, newer], 'a')
  assert.equal(preview.previous, sameDay)
  assert.equal(preview.next, newer)
  assert.equal(preview.projectLead, draft)
  assert.equal(previewArticle(draft, [original]).previous, null)
  assert.equal(previewArticle(draft, [sameDay], 'b').projectLead, sameDay)
})

test('login returns only to known editor pages', () => {
  for (const path of ['/admin?trash=post-1', '/admin/projects', '/admin/series', '/admin/write/new?series=java-1', '/admin/projects?edit=needle', '/admin/images', '/admin/stats', '/admin/profile', '/admin/settings', '/admin/write/post-1', '/admin/write/post-1?history=1', '/admin/write/post-1?history=1&version=23', '/admin/write/new?project=needle']) {
    assert.equal(studioDestination(path), path)
  }
  for (const path of ['//example.com', '/admin/login', '/admin?trash=', '/admin?trash=a&next=x', '/admin/write/post-1?history=1&next=x', '/admin/../', ['admin'], undefined]) {
    assert.equal(studioDestination(path), '/admin')
  }
})
