import assert from 'node:assert/strict'
import test from 'node:test'
import { groupExperiences, hasProfileActions, hasProfileIntro, hasWebResume, splitSkills } from '../app/utils/portfolio.ts'

test('project and author skills support mixed separators and preserve display order', () => {
  assert.deepEqual(splitSkills('Vue，TypeScript, Vue、Go  '), ['Vue', 'TypeScript', 'Go'])
  assert.deepEqual(splitSkills('   '), [])
})

test('experience groups keep the order within each type and omit empty groups', () => {
  const items = ['WORK', 'EDUCATION', 'UNCLASSIFIED', 'EDUCATION'].map((type, index) => ({ type, index }))
  const groups = groupExperiences(items)
  assert.deepEqual(groups.map(group => group.type), ['EDUCATION', 'WORK', 'UNCLASSIFIED'])
  assert.deepEqual(groups[0].items, [items[1], items[3]])
  assert.deepEqual(groupExperiences([]), [])
})

test('a contact or PDF can stand alone without generating an empty web resume', () => {
  const profile = { name: '访客测试', bio: '', skills: [], experiences: [] }
  assert.equal(hasProfileActions(profile), false)
  assert.equal(hasProfileIntro(profile), false)
  assert.equal(hasProfileIntro({ ...profile, intro: '在读学生' }), true)
  for (const item of [{ email: 'mail@example.com' }, { github: 'https://example.org' }, { resume: '/cv.pdf' }]) {
    assert.equal(hasProfileActions({ ...profile, ...item }), true)
    assert.equal(hasWebResume({ ...profile, ...item }), false)
  }
  assert.equal(hasWebResume({ ...profile, skills: ['Go'] }), true)
  assert.equal(hasWebResume({ ...profile, bio: '喜欢做工具。' }), true)
  assert.equal(hasWebResume({ ...profile, experiences: [{ type: 'EDUCATION' }] }), true)
})
