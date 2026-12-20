CREATE TABLE article_series (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(64) NOT NULL UNIQUE,
    summary VARCHAR(300) NOT NULL DEFAULT '',
    revision BIGINT NOT NULL DEFAULT 0
);

ALTER TABLE article ADD COLUMN series_id VARCHAR(64);
ALTER TABLE article ADD COLUMN series_position INT NOT NULL DEFAULT 0;
ALTER TABLE article ADD CONSTRAINT fk_article_series FOREIGN KEY (series_id) REFERENCES article_series(id);
CREATE INDEX series_contents ON article (series_id, draft, series_position);

ALTER TABLE article_revision ADD COLUMN series_id VARCHAR(64);
ALTER TABLE article_revision ADD COLUMN series_name VARCHAR(64);
