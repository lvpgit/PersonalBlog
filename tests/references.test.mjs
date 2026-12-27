import { test } from 'node:test'
import assert from 'node:assert/strict'
import { articleParts, internalLinks, locateReference } from '../app/utils/markdown.ts'
import { affectedLinks, linkIssue, linkStates } from '../app/utils/references.ts'

const origin = 'http://localhost:3000'
const site = 'https://blog.example'
const links = body => internalLinks(articleParts(body).links, origin, site)

test('reference positions count only real Markdown links and relocate a duplicate in an edited draft', () => {
  const path = '/articles/entry'
  const first = '[甲](entry)'
  const second = '[乙](https://blog.example/articles/entry?q=2#toc)'
  const live = ['`[代码](entry)` ![图片](entry) [外站](https://example.net/articles/entry)', first + ' ' + second].join('\n')
  assert.deepEqual(links(live).map(({ path, occurrence, line }) => [path, occurrence, line]), [[path, 1, 2], [path, 2, 2]])
  const find = body => locateReference(body, live, path, 2, origin, site)
  const target = find(live)
  assert.equal(live.split('\n')[1].slice(...target.range), 'https://blog.example/articles/entry?q=2#toc')
  assert.equal(find('新段落\n\n' + second + ' ' + first).line, 3)
  assert.equal(find(first), undefined)
  assert.equal(find(second + ' ' + second), undefined)
})

test('batches check each destination once and discard partial results on failure', async () => {
  const links = Array.from({ length: 101 }, (_, i) => ({ path: '/articles/post-' + i }))
  const calls = []
  const states = await linkStates([...links, ...links], async paths => {
    calls.push(paths.length)
    return Object.fromEntries(paths.map(path => [path, 'public']))
  })
  assert.deepEqual(calls, [100, 1])
  assert.equal(Object.keys(states).length, 101)
  assert.equal(linkIssue(links[0].path, 'public'), undefined)
  assert.equal(linkIssue('/articles/post-1', 'hidden'), '所属项目已隐藏')
  assert.equal(linkIssue('/projects/one', 'hidden'), '项目已隐藏')
  await assert.rejects(linkStates(links, async paths => {
    if (paths.length === 1) throw Error('unavailable')
    return states
  }), /unavailable/)
})

test('a project only closes its articles and orphaned series when hidden, and excludes disappearing sources', () => {
  const project = '/projects/project'
  const targets = [project, '/articles/a', '/articles/a', '/series/one', '/series/two', '/articles/b']
  const post = (id, project, seriesId, paths = []) => ({ id, project, seriesId, links: paths.map(path => ({ path })) })
  const data = [
    post('a', 'project', 'one', targets), post('b', 'project', 'two'), post('c', 'other', 'two'),
    post('outside', 'other', '', targets), post('single', null, '', [project]),
  ]
  const impact = (path, hide = false) => affectedLinks(data, path, hide).map(s => [s.id, s.links.map(link => link.path)])
  assert.deepEqual(impact(project, true), [['outside', targets.filter(path => path !== '/series/two')], ['single', [project]]])
  assert.deepEqual(impact(project), [['a', [project]], ['outside', [project]], ['single', [project]]])
  assert.deepEqual(impact('/articles/a'), [['outside', ['/articles/a', '/articles/a', '/series/one']]])
  assert.deepEqual(impact('/series/two'), [['a', ['/series/two']], ['outside', ['/series/two']]])
})
