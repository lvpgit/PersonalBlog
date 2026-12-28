-- 已上传的同图可以有多个历史地址，保留各自的引用和权限。
ALTER TABLE image_upload ADD COLUMN sha256 CHAR(64);
ALTER TABLE image_upload ADD COLUMN trashed_at BIGINT;
ALTER TABLE image_upload ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE image_upload ADD COLUMN purging BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX image_content ON image_upload (sha256);

-- 仅串行化跨实例的查重入库和旧图补录，阅读和写文章不使用这把锁。
CREATE TABLE image_storage_lock (id INT PRIMARY KEY);
INSERT INTO image_storage_lock (id) VALUES (1);
