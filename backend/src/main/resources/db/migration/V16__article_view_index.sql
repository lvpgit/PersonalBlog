-- 写作台只汇总当前页文章的历史浏览量。
CREATE INDEX daily_stats_path ON daily_stats (path);
