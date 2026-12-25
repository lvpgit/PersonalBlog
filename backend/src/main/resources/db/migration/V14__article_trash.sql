-- 同一篇文章的草稿和发布稿共用清理时间，项目或专栏变更不延长保留期。
ALTER TABLE article ADD COLUMN purge_at BIGINT;
CREATE INDEX article_trash ON article (purge_at);
