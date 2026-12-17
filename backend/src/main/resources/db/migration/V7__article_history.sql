CREATE TABLE article_revision (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    article_row BIGINT NOT NULL,
    published_at BIGINT,
    title VARCHAR(120) NOT NULL,
    summary VARCHAR(220) NOT NULL,
    body MEDIUMTEXT NOT NULL,
    tags TEXT NOT NULL,
    project VARCHAR(64),
    project_name VARCHAR(48),
    FOREIGN KEY (article_row) REFERENCES article(row_id) ON DELETE CASCADE,
    INDEX revision_history (article_row, id)
);

-- changed_at 也会因置顶等操作更新，旧稿无法确定发布时间。
INSERT INTO article_revision (article_row, title, summary, body, tags, project, project_name)
SELECT a.row_id, a.title, a.summary, a.body, a.tags, a.project, p.name
FROM article a LEFT JOIN project p ON p.id = a.project
WHERE a.draft = FALSE;
