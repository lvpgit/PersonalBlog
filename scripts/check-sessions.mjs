import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { request } from '@playwright/test'
import { withBackends } from './bench-site.mjs'

const session = async (client, api) => (await client.get(api + '/api/session', { failOnStatusCode: true })).json()
const account = async (client, api) => (await client.get(api + '/api/admin/account')).status()
const csrf = async (client, api) => ({ 'X-CSRF-TOKEN': (await session(client, api)).csrfToken })
const cookie = async client => (await client.storageState()).cookies.find(c => c.name === 'PERSONAL_BLOG_SESSION')

await withBackends(async ({ start, login }) => {
  const first = await start('后端 A')
  const { api: b } = await start('后端 B')
  const author = await request.newContext()
  const other = await request.newContext()
  try {
    assert.equal((await author.get(b + '/api/feed')).status(), 200)
    assert.ok(!await cookie(author))
    assert.equal(await account(author, b), 401)
    const token = await csrf(author, b)
    const guest = await cookie(author)
    assert.ok(guest?.httpOnly && guest.sameSite === 'Lax')
    const signIn = (client, api, headers, form = login) => client.post(api + '/api/login', { form, headers })
    assert.equal((await signIn(author, first.api, token)).status(), 204)
    const signedIn = await cookie(author)
    assert.ok(signedIn?.value && signedIn.value !== guest.value)
    assert.equal((await session(author, b)).authenticated, true)
    assert.equal(await account(author, b), 200)
    assert.equal((await author.post(b + '/api/logout', { headers: token })).status(), 403)
    console.log('跨实例登录、Cookie 轮换和 CSRF 校验通过')

    const logoutToken = await csrf(author, b)
    await first.stop()
    const { api: a } = await start('后端 A 重启')
    assert.equal(await account(author, a), 200)
    assert.equal((await signIn(other, b, await csrf(other, a))).status(), 204)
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
  }
})
