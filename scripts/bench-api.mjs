import { author, measure } from './bench-http.mjs'
import { withBackends } from './bench-site.mjs'

// 只在临时库造数。每 10 篇公开文章另带一份草稿、一篇撤回稿和一篇隐藏项目的文章。
function seed(mysql, first, last) {
  mysql(`SET SESSION cte_max_recursion_depth = 2000;
    INSERT INTO article (id, draft, title, summary, body, tags, project, post_date, changed_at, withdrawn, pinned, featured)
    WITH RECURSIVE seq(n) AS (SELECT ${first} UNION ALL SELECT n + 1 FROM seq WHERE n < ${last}),
      versions(kind) AS (SELECT 0 UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3)
    SELECT CONCAT(CASE kind WHEN 2 THEN 'withdrawn-' WHEN 3 THEN 'hidden-' ELSE 'bench-' END, n),
      kind = 1, CONCAT('开发笔记 ', n), '数据库与接口的运行记录',
      CONCAT(REPEAT('一次本地调试记录，分析接口耗时与连接池的使用情况。', 48),
        IF(n % 5 = 0, '事务隔离级别', '常规排查'), n),
      IF(n % 3 = 0, '["Java","MySQL"]', '["Java"]'),
      CASE WHEN kind = 3 THEN 'hidden' WHEN n % 4 = 0 THEN 'blog' END,
      DATE_ADD('2020-01-01', INTERVAL (n DIV 4) DAY), 1700000000000 + (n DIV 2),
      kind = 2, n % 67 = 0, n % 31 = 0
    FROM seq CROSS JOIN versions WHERE kind = 0 OR n % 10 = 0;
    ANALYZE TABLE article;`)
}

const studio = process.argv.includes('--studio')
await withBackends(async ({ start, mysql, login }) => {
  const { api } = await start('接口基准')
  mysql(`INSERT INTO project (id, name, status, stack, note, position, hidden)
    VALUES ('blog', '博客项目', '维护中', '[]', '', 1, 0), ('hidden', '隐藏项目', '维护中', '[]', '', 0, 1)`)
  if (studio) mysql("INSERT INTO article_series (id, name) VALUES ('db', '数据库实践')")
  for (const [first, size] of [[1, 200], [201, 2000]]) {
    seed(mysql, first, size)
    console.log('公开文章', size, '篇，直连 Java，每个接口预热后测量 100 次')
    const total = count => `"total":${count},`
    if (studio) {
      mysql(`UPDATE article SET series_id = 'db', series_position = row_id WHERE project = 'blog'`)
      const writer = await author(api, login)
      try {
        const routes = [
          ['/api/admin/articles?page=1', total(size * 1.2)],
          ['/api/admin/articles?page=1&status=published&project=blog&series=db&tag=MySQL&q=开发', total(Math.floor(size / 12))],
          ['/api/admin/projects/counts', '"published":' + size / 4],
          ['/api/admin/series/counts', '"visible":' + size / 4],
        ]
        for (const route of routes) await measure(api, [route], 1, 100, 12, 0, { cookie: writer.cookie })
      } finally {
        await writer.close()
      }
      continue
    }
    const routes = [
      ['/api/feed', total(size)],
      ['/api/feed/recent', '"title"'],
      ['/api/feed/recent?featuredFirst=true', '"title"'],
      ['/api/articles/bench-101', '"body"'],
      ['/api/projects/blog', '"records"'],
      ['/api/feed?tag=MySQL', total(Math.floor(size / 3))],
      ['/api/feed?q=事务%20隔离', total(size / 5)],
      ['/api/feed?q=未命中的内容', total(0)],
    ]
    for (const route of routes) await measure(api, [route], 4, 100, 3)
  }
}, false)
