import assert from 'node:assert/strict'
import test from 'node:test'
import { longestGap, summary } from '../scripts/capacity-load.mjs'
import { resources } from '../scripts/capacity-stats.mjs'

function sample(service, time, cpu, mib, inactive = 0) {
  const bytes = mib * 1024 * 1024
  return { service, time, cpu, bytes, high: bytes, cache: inactive * 1024 * 1024, kills: 0 }
}

test('同一时段汇总容器内存，区分工作集、缓存和不同时刻的单服务峰值', () => {
  const result = resources([
    sample('backend', 10, 0, 140, 40), sample('frontend', 10.1, 0, 10),
    sample('backend', 10.5, 250_000, 20), sample('frontend', 10.6, 500_000, 90),
  ])
  assert.equal(result.services.backend.cpuPct, 50)
  assert.equal(result.services.frontend.cpuPct, 100)
  assert.equal(result.services.backend.peakMiB, 100)
  assert.equal(result.services.frontend.peakMiB, 90)
  assert.equal(result.peakMiB, 110)
  assert.equal(result.chargedMiB, 150)
})

test('构建日志乱序时按容器共用时钟对齐，不把退出的进程计入版本切换', () => {
  const result = resources([
    sample('backend', 10.1, 1_000_000, 100), sample('backend', 10.6, 1_500_000, 100),
    sample('backend', 12, 20_000, 30), sample('backend', 12.5, 120_000, 30),
    sample('nuxtBuild', 10, 0, 80), sample('nuxtBuild', 10.7, 500_000, 120),
  ])
  assert.equal(result.services.backend.cpuPct, 60)
  assert.equal(result.services.backend.peakCpuPct, 100)
  assert.equal(result.compile.peakMiB, 220)
  assert.equal(result.afterCompile.peakMiB, 30)
  assert.equal(result.peakMiB, 220)
})

test('只统计完整且校验通过的响应耗时，错误和限流分别计入总请求', () => {
  const success = Array.from({ length: 100 }, (_, i) => ({ status: 200, ms: 100 - i }))
  const failures = [429, 503, 'TimeoutError', 'invalid'].map(status => ({ status, ms: 10_000 }))
  assert.deepEqual(summary([...success, ...failures], 10), {
    count: 104, codes: { 200: 100, 429: 1, 503: 1, TimeoutError: 1, invalid: 1 },
    okPerSec: 10, p50: 50, p95: 95, p99: 99,
  })
  assert.equal(summary(failures, 10).p95, null)
})

test('多段访问中断分别计时，报告最长一次', () => {
  const status = [503, 502, 503, 200, 200, 'TimeoutError', 200]
  assert.equal(longestGap(status.map((status, i) => ({ status, at: i * 250 }))), 0.8)
  assert.equal(longestGap([{ status: 200, at: 250 }]), 0)
})
