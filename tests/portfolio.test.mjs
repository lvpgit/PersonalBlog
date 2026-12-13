import assert from 'node:assert/strict'
import test from 'node:test'
import { splitSkills } from '../app/utils/portfolio.ts'

test('project and author skills support mixed separators and preserve display order', () => {
  assert.deepEqual(splitSkills('Vue，TypeScript, Vue、Go  '), ['Vue', 'TypeScript', 'Go'])
  assert.deepEqual(splitSkills('   '), [])
})
