import { test } from 'node:test'
import assert from 'node:assert/strict'
import { visitCount, visitSummary, visitTicks } from '../app/utils/stats.ts'

test('period changes keep seven-day and all-time views distinct from profile actions', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ views: i + 1, visitors: null, about: 1, downloads: 2 }))
  const month = visitSummary({ total: 1000, days })
  assert.deepEqual(month, { today: 30, yesterday: 29, week: 189, total: 1000, period: 465, about: 30, downloads: 60,
    todayVisitors: null, sampledDays: 0, dailyAverage: null })
  const week = visitSummary({ total: 1000, days: days.slice(-7) })
  assert.deepEqual(week, { ...month, period: 189, about: 7, downloads: 14 })
})

test('daily UV averages include zero and today but exclude unmeasured days', () => {
  const days = [null, 2, 0, 4, null, 1, 3].map(visitors => ({ views: 8, about: 0, downloads: 0, visitors }))
  const summary = visitSummary({ days, total: 56 })
  assert.equal(summary.todayVisitors, 3)
  assert.equal(summary.sampledDays, 5)
  assert.equal(summary.dailyAverage, 2)
  assert.equal(summary.period, 56)
  assert.equal(visitSummary({ days: days.slice(-3), total: 56 }).dailyAverage, 2)
  assert.equal(visitSummary({ days: days.slice(-4), total: 56 }).dailyAverage, 8 / 3)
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
