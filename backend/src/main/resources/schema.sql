CREATE TABLE IF NOT EXISTS project (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(48) NOT NULL UNIQUE,
    title VARCHAR(48) NOT NULL DEFAULT '',
    status VARCHAR(12) NOT NULL,
    stack TEXT NOT NULL,
    summary VARCHAR(300) NOT NULL DEFAULT '',
    note TEXT NOT NULL,
    repo VARCHAR(500) NOT NULL DEFAULT '',
    demo VARCHAR(500) NOT NULL DEFAULT '',
    position BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS portfolio (
    id INT PRIMARY KEY,
    revision BIGINT NOT NULL DEFAULT 0,
    featured_id VARCHAR(64),
    profile TEXT,
    FOREIGN KEY (featured_id) REFERENCES project(id)
);

CREATE TABLE IF NOT EXISTS article (
    row_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    id VARCHAR(64) NOT NULL,
    draft BOOLEAN NOT NULL,
    title VARCHAR(120) NOT NULL,
    summary VARCHAR(220) NOT NULL,
    body MEDIUMTEXT NOT NULL,
    tags TEXT NOT NULL,
    project VARCHAR(64),
    post_date DATE NOT NULL,
    changed_at BIGINT NOT NULL,
    UNIQUE (id, draft),
    FOREIGN KEY (project) REFERENCES project(id),
    INDEX article_feed (draft, post_date, changed_at)
);
