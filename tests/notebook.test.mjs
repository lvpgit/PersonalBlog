import assert from 'node:assert/strict'
import test from 'node:test'
import { beijingMinute, compactDate, localDate, publicationTime, readMinutes, scheduleLabel } from '../app/utils/notebook.ts'
import { studioDestination } from '../app/utils/studio.ts'
import { previewArticle } from '../app/utils/visitorPreview.ts'

test('dates and reading time use the same format throughout the blog', () => {
  assert.equal(localDate(new Date(2026, 0, 3)), '2026-01-03')
  assert.equal(compactDate('2026-01-03'), '01.03')
  assert.equal(readMinutes('测试'), 1)
  assert.equal(readMinutes('字'.repeat(321)), 2)
})

test('the scheduling input and label use Beijing time across a year boundary', () => {
  const time = Date.parse('2026-12-31T16:05:00Z')
  assert.equal(beijingMinute(time), '2027-01-01T00:05')
  assert.equal(publicationTime('2027-01-01T00:05'), time)
  assert.equal(scheduleLabel(time), '2027.01.01 00:05')
  assert.ok(Number.isNaN(publicationTime('')))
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
  for (const path of ['/admin?trash=post-1', '/admin?project=needle', '/admin?series=column-1', '/admin/projects', '/admin/series', '/admin/write/new?series=java-1', '/admin/projects?edit=needle', '/admin/images', '/admin/images?view=check',
    '/admin/write/post-1?picture=10&rev=12345', '/admin/links', '/admin/links?target=projects/needle',
    '/admin/write/post-1?ref=series/java&at=3&back=1', '/admin/stats', '/admin/profile', '/admin/settings', '/admin/write/post-1', '/admin/write/post-1?history=1', '/admin/write/post-1?history=1&version=23', '/admin/write/new?project=needle']) {
    assert.equal(studioDestination(path), path)
  }
  for (const path of ['//example.com', '/admin/login', '/admin?trash=', '/admin?trash=a&next=x', '/admin?project=x&next=y', '/admin?series=../', '/admin/write/post-1?history=1&next=x', '/admin/../',
    '/admin/images?view=check&next=bad', '/admin/images?view=other', '/admin/write/post-1?picture=0&rev=123',
    '/admin/write/post-1?picture=2&rev=123&next=bad', '/admin/links?target=//example.com', '/admin/write/post-1?ref=articles/b&at=0',
    '/admin/write/post-1?ref=articles/b&at=1&next=other', ['admin'], undefined]) {
    assert.equal(studioDestination(path), '/admin')
  }
})
