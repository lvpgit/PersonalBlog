-- 公开列表三种排序均以 id 打破同一时刻的并列，末尾 project 供可见性检查使用。
CREATE INDEX article_recent ON article (draft, withdrawn, post_date DESC, changed_at DESC, id DESC, project);
CREATE INDEX article_pinned ON article (draft, withdrawn, pinned DESC, post_date DESC, changed_at DESC, id DESC, project);
CREATE INDEX article_featured ON article (draft, withdrawn, featured DESC, post_date DESC, changed_at DESC, id DESC, project);

-- 同一项目内的前后篇与项目时间线。独立笔记使用 project IS NULL。
CREATE INDEX article_context ON article (project, draft, withdrawn, post_date, changed_at, id);
ALTER TABLE article DROP INDEX article_feed;
