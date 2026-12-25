import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { request } from '@playwright/test'
import { withBackends } from './bench-site.mjs'

await withBackends(async ({ start, login }) => {
  const { api: a } = await start('定时发布 A')
  const { api: b } = await start('定时发布 B')
  const client = await request.newContext()
  const read = async url => (await client.get(url, { failOnStatusCode: true })).json()
  const csrf = async () => ({ 'X-CSRF-TOKEN': (await read(a + '/api/session')).csrfToken })
  try {
    await client.post(a + '/api/login', { form: login, headers: await csrf(), failOnStatusCode: true })
    const headers = await csrf()
    const base = '/api/admin/articles'
    const article = { id: 'test-schedule', title: '定时发布测试', body: '测试正文', project: 'needle' }
    const path = base + '/' + article.id
    const schedule = (version, scheduledAt) => client.put(a + base + '/schedule', {
      headers, data: { article, version, scheduledAt },
    })

    // 两个实例同时取消和改期。关联项目可覆盖 MySQL 更新外键索引时的锁顺序。
    let version
    const later = Date.now() + 3_600_000
    for (let i = 0; i < 10; i++) {
      const planned = await schedule(version, later + i)
      assert.equal(planned.status(), 200)
      const current = (await planned.json()).changedAt
      const [cancel, move] = await Promise.all([
        client.post(b + path + '/actions', { headers, data: { action: 'CANCEL_SCHEDULE', version: current } }),
        schedule(current, later + 100 + i),
      ])
      const result = await read(b + path)
      assert.deepEqual([cancel.status(), move.status()], cancel.ok() ? [204, 409] : [409, 200])
      assert.equal(result.draft.scheduledAt, cancel.ok() ? undefined : later + 100 + i)
      version = result.changedAt
    }

    const due = Date.now() + 2000
    assert.equal((await schedule(version, due)).status(), 200)
    while ((await read(b + path)).draft && Date.now() < due + 30_000) await delay(500)
    const live = await read(b + '/api/articles/' + article.id)
    assert.equal(live.title, article.title)
    const history = await read(a + path + '/versions')
    assert.equal(history.length, 1)
    assert.ok(history[0].publishedAt >= due)
    assert.ok(!(await read(b + path)).draft)
    console.log('双实例取消和改期冲突、到期只发布一次检查通过')
  } finally {
    await client.dispose()
  }
})
