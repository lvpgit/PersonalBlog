import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { request } from '@playwright/test'
import { withBackends } from './bench-site.mjs'

const session = async (client, api) => (await client.get(api + '/api/session', { failOnStatusCode: true })).json()
const sessions = '/api/admin/account/sessions'
const devices = async (client, api) => (await client.get(api + sessions, { failOnStatusCode: true })).json()
const account = async (client, api) => (await client.get(api + '/api/admin/account')).status()
const csrf = async (client, api) => ({ 'X-CSRF-TOKEN': (await session(client, api)).csrfToken })
const cookie = async client => (await client.storageState()).cookies.find(c => c.name === 'PERSONAL_BLOG_SESSION')

// 在隔离的 Redis 中一次执行，复现同一时间戳下的淘汰和超时回调。
function checkLoginAttempts(evalRedis) {
  const script = readFileSync(new URL('../backend/src/main/resources/lua/login-attempts.lua', import.meta.url), 'utf8')
  const result = evalRedis(`
    local function attempt(user, id, action)
        local ARGV = {user, id, action}
        ${script}
    end
    for i = 1, 300 do
        assert(attempt('user'..i, 'id'..i, 'reserve') == 0)
    end
    assert(redis.call('ZCARD', KEYS[1]) == 256 and redis.call('HLEN', KEYS[2]) == 256)
    for i = 1, 300 do
        local kept = redis.call('ZSCORE', KEYS[3], 'id'..i) ~= false
        assert(kept == (i > 44))
    end

    for i = 1, 4 do
        assert(attempt('user300', 'fail'..i, 'reserve') == 0)
        attempt('user300', 'fail'..i, 'failure')
    end
    assert(attempt('user300', 'next', 'reserve') == 1)
    redis.call('ZADD', KEYS[3], 0, 'id300')
    assert(attempt('user300', 'next', 'reserve') == 0)
    attempt('user300', 'id300', 'success')
    assert(attempt('user300', 'extra', 'reserve') == 1)
    return 'OK'
  `, 'test:{login}:recent', 'test:{login}:accounts', 'test:{login}:deadlines')
  assert.equal(result, 'OK')
  console.log('账号容量、并发占位过期和迟到结果校验通过')
}

await withBackends(async ({ start, login, evalRedis }) => {
  checkLoginAttempts(evalRedis)
  const first = await start('后端 A')
  const { api: b } = await start('后端 B')
  const author = await request.newContext()
  const other = await request.newContext({ userAgent: 'Mozilla/5.0 (iPhone) Version/17.0 Safari/605.1.15' })
  const visitor = await request.newContext({ userAgent: 'Mozilla/5.0 (Android) Chrome/120.0 EdgA/120.0' })
  try {
    assert.equal((await author.get(b + '/api/feed')).status(), 200)
    assert.ok(!await cookie(author))
    assert.equal(await account(author, b), 401)
    assert.equal((await author.get(b + sessions)).status(), 401)
    const token = await csrf(author, b)
    const guest = await cookie(author)
    assert.ok(guest?.httpOnly && guest.sameSite === 'Lax')
    const signIn = (client, api, headers, form = login) => client.post(api + '/api/login', { form, headers })
    const invalid = { ...login, password: 'invalid-test-input' }
    // 匿名请求即使密码正确，缺少 CSRF 令牌也无法登录，且不应消耗名额。
    assert.equal((await signIn(author, b, {})).status(), 401)
    assert.equal(await account(author, first.api), 401)
    for (const api of [first.api, b, first.api, b]) {
      assert.equal((await signIn(author, api, token, invalid)).status(), 401)
    }
    assert.equal((await signIn(author, first.api, token)).status(), 204)
    const signedIn = await cookie(author)
    assert.ok(signedIn?.value && signedIn.value !== guest.value)
    assert.equal((await session(author, b)).authenticated, true)
    assert.equal(await account(author, b), 200)
    assert.equal((await author.post(b + '/api/logout', { headers: token })).status(), 403)
    console.log('跨实例登录、Cookie 轮换和 CSRF 校验通过')

    // 登录成功后，另一个实例也应重置该账号的失败次数。
    const otherToken = await csrf(other, first.api)
    for (const api of [first.api, b]) {
      assert.equal((await signIn(other, api, otherToken, invalid)).status(), 401)
    }

    const missing = { username: 'missing-' + randomUUID(), password: 'invalid-test-input' }
    const visitorToken = await csrf(visitor, b)
    for (let i = 0; i < 2; i++) {
      assert.equal((await signIn(other, first.api, otherToken, missing)).status(), 401)
      assert.equal((await signIn(visitor, b, visitorToken, missing)).status(), 401)
    }
    const [initial] = await devices(author, b)
    assert.ok(initial.current && Number.isFinite(Date.parse(initial.loginAt)))
    assert.deepEqual(Object.keys(initial).sort(), ['browser', 'current', 'id', 'lastActiveAt', 'loginAt', 'os'])
    const rawId = Buffer.from(decodeURIComponent(signedIn.value), 'base64').toString()
    assert.ok(!JSON.stringify(initial).includes(rawId) && !JSON.stringify(initial).includes(signedIn.value))
    const logoutToken = await csrf(author, b)
    await first.stop()
    const { api: a } = await start('后端 A 重启')
    assert.equal(await account(author, a), 200)
    // 重启后两个实例同时争用最后一个名额，只有一次能进入密码校验。
    const results = await Promise.all([
      signIn(other, a, otherToken, missing),
      signIn(visitor, b, visitorToken, { ...missing, username: ' ' + missing.username + ' ' }),
    ])
    assert.deepEqual(results.map(r => r.status()).sort(), [401, 429])
    const blocked = await signIn(other, a, otherToken, missing)
    assert.equal(blocked.status(), 429)
    const seconds = Number(blocked.headers()['retry-after'])
    assert.ok(seconds > 1 && seconds <= 60)
    await delay(1100)
    const retry = await signIn(visitor, b, visitorToken, missing)
    assert.equal(retry.status(), 429)
    const remaining = Number(retry.headers()['retry-after'])
    assert.ok(remaining > 0 && remaining < seconds)
    assert.equal((await signIn(other, b, await csrf(other, a))).status(), 204)
    console.log('跨实例失败计数、并发预留、冷却倒计时、账号隔离和登录成功清零通过')
    const [current, phone] = await devices(author, a)
    assert.equal(current.id, initial.id)
    assert.equal(current.loginAt, initial.loginAt)
    assert.ok(current.current && !phone.current && phone.browser === 'Safari' && phone.os === 'iOS')
    assert.equal((await devices(other, b))[0].id, phone.id)
    const revoke = id => author.delete(b + sessions + '/' + id, { headers: logoutToken })
    assert.equal((await author.delete(a + sessions + '/' + phone.id)).status(), 403)
    assert.equal((await revoke(current.id)).status(), 204)
    assert.equal((await devices(author, a)).length, 2)
    assert.equal((await signIn(visitor, a, visitorToken)).status(), 204)
    const android = (await devices(author, b)).find(device => device.os === 'Android')
    assert.equal(android.browser, 'Edge')
    assert.equal((await revoke(android.id)).status(), 204)
    assert.equal((await revoke(android.id)).status(), 204)
    assert.equal((await devices(other, a)).length, 2)
    assert.equal(await account(visitor, a), 401)
    assert.equal(await account(other, a), 200)
    console.log('跨实例设备列表、重启保留登录时间、单独退出及当前设备保护通过')

    const old = await request.newContext({ storageState: await author.storageState() })
    try {
      assert.equal((await author.post(a + '/api/logout', { headers: logoutToken })).status(), 204)
      assert.ok(!await cookie(author))
      assert.equal(await account(old, b), 401)
      assert.equal(await account(other, a), 200)
    } finally {
      await old.dispose()
    }
    console.log('重启保留会话、跨实例退出和独立设备会话通过')

    assert.equal((await signIn(author, a, await csrf(author, a))).status(), 204)
    assert.equal((await signIn(visitor, b, await csrf(visitor, a))).status(), 204)
    assert.equal((await devices(author, b)).length, 3)
    assert.equal((await author.delete(b + sessions + '/others', { headers: await csrf(author, a) })).status(), 204)
    assert.equal((await devices(author, a)).length, 1)
    assert.equal(await account(visitor, b), 401)
    assert.equal(await account(other, a), 401)
    assert.equal((await signIn(other, b, await csrf(other, a))).status(), 204)
    console.log('一键退出其他设备和重新登录通过')

    const newPassword = randomUUID()
    const change = await author.put(a + '/api/admin/account/password', {
      headers: await csrf(author, b), data: { currentPassword: login.password, newPassword },
    })
    assert.equal(change.status(), 204)
    assert.equal(await account(author, b), 401)
    assert.equal(await account(other, b), 401)
    assert.equal((await signIn(other, b, await csrf(other, a))).status(), 401)
    const changed = { username: login.username, password: newPassword }
    assert.equal((await signIn(other, b, await csrf(other, a), changed)).status(), 204)
    assert.equal(await account(other, a), 200)
    console.log('改密后全部旧会话失效，新密码可在任一实例使用')
  } finally {
    await author.dispose()
    await other.dispose()
    await visitor.dispose()
  }
})
