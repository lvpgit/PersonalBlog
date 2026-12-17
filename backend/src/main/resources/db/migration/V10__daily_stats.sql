CREATE TABLE daily_stats (
    stat_date DATE NOT NULL,
    path VARCHAR(80) NOT NULL,
    hits BIGINT NOT NULL DEFAULT 1,
    PRIMARY KEY (stat_date, path)
);
