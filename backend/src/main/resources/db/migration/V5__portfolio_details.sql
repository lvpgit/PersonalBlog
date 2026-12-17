ALTER TABLE profile ADD COLUMN avatar VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE profile ADD COLUMN resume VARCHAR(100) NOT NULL DEFAULT '';

CREATE TABLE profile_experience (
    profile_id INT NOT NULL,
    position INT NOT NULL,
    period VARCHAR(40) NOT NULL,
    title VARCHAR(60) NOT NULL,
    organization VARCHAR(80) NOT NULL,
    description VARCHAR(320) NOT NULL,
    PRIMARY KEY (profile_id, position),
    FOREIGN KEY (profile_id) REFERENCES profile(id) ON DELETE CASCADE
);

ALTER TABLE project ADD COLUMN period VARCHAR(40) NOT NULL DEFAULT '';
ALTER TABLE project ADD COLUMN role VARCHAR(48) NOT NULL DEFAULT '';
ALTER TABLE project ADD COLUMN cover VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE project ADD COLUMN diagram VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE project ADD COLUMN architecture TEXT;
ALTER TABLE project ADD COLUMN challenge TEXT;
ALTER TABLE project ADD COLUMN outcome TEXT;
ALTER TABLE project ADD COLUMN snippet TEXT;
ALTER TABLE project ADD COLUMN search_demo BOOLEAN NOT NULL DEFAULT FALSE;

-- 仅为旧版自带的 Needle 示例启用演示，保留作者的原字段。
UPDATE project SET search_demo = TRUE, period = '2026.11 — 至今', role = '独立开发'
WHERE id = 'needle' AND name = 'Needle' AND title = '中文全文搜索引擎'
  AND summary = '给自己的笔记加上全文搜索。从切分一个中文句子开始，逐步实现索引、查询和排序。'
  AND note = '目前可以按多个关键词查找文章。接下来打算把标题命中和正文命中分开计分，用一小组真实查询检查排序效果。'
  AND repo = '' AND demo = '';
