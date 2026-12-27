import { test } from 'node:test'
import assert from 'node:assert/strict'
import { previousTotals, visitRecorded, visitChange, visitCount, visitSummary, visitTicks } from '../app/utils/stats.ts'

test('period changes keep seven-day and all-time views distinct from profile actions', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ views: i + 1, articleViews: 1, projectViews: 0, visitors: null, about: 1, downloads: 2 }))
  const month = visitSummary({ total: 1000, days })
  assert.deepEqual(month, { today: 30, yesterday: 29, week: 189, total: 1000, views: 465, articleViews: 30, projectViews: 0, about: 30, downloads: 60,
    todayVisitors: null, sampledDays: 0, dailyAverage: null })
  const week = visitSummary({ total: 1000, days: days.slice(-7) })
  assert.deepEqual(week, { ...month, views: 189, articleViews: 7, about: 7, downloads: 14 })
})

test('daily UV averages include zero and today but exclude unmeasured days', () => {
  const days = [null, 2, 0, 4, null, 1, 3].map(visitors => ({ views: 8, articleViews: 3, projectViews: 1, about: 0, downloads: 0, visitors }))
  const summary = visitSummary({ days, total: 56 })
  assert.equal(summary.todayVisitors, 3)
  assert.equal(summary.sampledDays, 5)
  assert.equal(summary.dailyAverage, 2)
  assert.equal(summary.views, 56)
  assert.equal(visitSummary({ days: days.slice(-3), total: 56 }).dailyAverage, 2)
  assert.equal(visitSummary({ days: days.slice(-4), total: 56 }).dailyAverage, 8 / 3)
})

test('comparisons distinguish inactivity, legacy records and unmeasured days', () => {
  const quiet = { visitors: 0, views: 0, articleViews: 0, projectViews: 0, downloads: 0 }
  const missing = { ...quiet, visitors: null }
  const earlier = { ...missing, views: 19, articleViews: 11, projectViews: 5 }
  assert.equal(visitRecorded(missing), false)
  assert.equal(visitRecorded({ ...missing, downloads: 1 }), true)
  assert.deepEqual(previousTotals({ days: [quiet, quiet], previousDays: [earlier, quiet] }),
    { views: 19, articleViews: 11, projectViews: 5 })
  assert.equal(previousTotals({ days: [missing], previousDays: [earlier] }), null)
  assert.equal(previousTotals({ days: [quiet], previousDays: [missing] }), null)
})

test('changes show actual counts at a zero baseline and never round growth to zero', () => {
  assert.equal(visitChange(0, 0), '持平')
  assert.equal(visitChange(35, 0), '+35 次')
  assert.equal(visitChange(4, 3), '增长 33.3%')
  assert.equal(visitChange(63, 90), '下降 30%')
  assert.equal(visitChange(0, 6), '下降 100%')
  assert.equal(visitChange(4001, 4000), '增长 <0.1%')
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
