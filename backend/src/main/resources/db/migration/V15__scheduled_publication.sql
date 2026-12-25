-- 预约只属于当前草稿，已发布版本仍按原有可见性规则展示。
ALTER TABLE article ADD COLUMN scheduled_at BIGINT;
CREATE INDEX article_schedule ON article (scheduled_at);
