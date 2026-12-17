import { test } from 'node:test'
import assert from 'node:assert/strict'
import { visitCount, visitSummary, visitTicks } from '../app/utils/stats.ts'

test('period changes keep seven-day and all-time views distinct from profile actions', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ views: i + 1, about: 1, downloads: 2 }))
  const month = visitSummary({ total: 1000, days })
  assert.deepEqual(month, { today: 30, yesterday: 29, week: 189, total: 1000, period: 465, about: 30, downloads: 60 })
  const week = visitSummary({ total: 1000, days: days.slice(-7) })
  assert.deepEqual(week, { ...month, period: 189, about: 7, downloads: 14 })
})

test('readable counts retain small totals and abbreviate larger values in Chinese', () => {
  assert.equal(visitCount(12862), '12,862')
  assert.equal(visitCount(20000000), '2000万')
  assert.equal(visitCount(123456789), '1.23亿')
})

test('trend axis always covers the peak with equal integer steps', () => {
  for (const peak of [0, 1, 2, 3, 4, 9, 17, 55, 99, 101, 12345, 1000000]) {
    const ticks = visitTicks(peak)
    assert.equal(ticks[0], 0)
    assert.ok(ticks.length <= 5 && ticks.at(-1) >= peak)
    assert.ok(ticks[1] > 0 && ticks.every((n, i) => Number.isInteger(n) && n === i * ticks[1]))
  }
})
