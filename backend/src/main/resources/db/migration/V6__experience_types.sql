-- 旧版没有分类，保留原顺序和文本，交给作者确认。
ALTER TABLE profile_experience ADD COLUMN type VARCHAR(16) NOT NULL DEFAULT 'UNCLASSIFIED';
ALTER TABLE profile_experience ADD COLUMN degree VARCHAR(32);
ALTER TABLE profile_experience ADD COLUMN department VARCHAR(60);
