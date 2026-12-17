import assert from 'node:assert/strict'
import test from 'node:test'
import { compactDate, localDate, readMinutes } from '../app/utils/notebook.ts'
import { studioDestination } from '../app/utils/studio.ts'

test('dates and reading time use the same format throughout the blog', () => {
  assert.equal(localDate(new Date(2026, 0, 3)), '2026-01-03')
  assert.equal(compactDate('2026-01-03'), '01.03')
  assert.equal(readMinutes('测试'), 1)
  assert.equal(readMinutes('字'.repeat(321)), 2)
})

test('login returns only to known editor pages', () => {
  for (const path of ['/admin/projects', '/admin/projects?edit=needle', '/admin/images', '/admin/stats', '/admin/profile', '/admin/settings', '/admin/write/post-1', '/admin/write/post-1?history=1', '/admin/write/post-1?history=1&version=23', '/admin/write/new?project=needle']) {
    assert.equal(studioDestination(path), path)
  }
  for (const path of ['//example.com', '/admin/login', '/admin/write/post-1?history=1&next=x', '/admin/../', ['admin'], undefined]) {
    assert.equal(studioDestination(path), '/admin')
  }
})
