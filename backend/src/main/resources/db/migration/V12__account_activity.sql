CREATE TABLE account_activity (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    occurred_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    event_type VARCHAR(32) NOT NULL,
    browser VARCHAR(32) NOT NULL,
    os VARCHAR(24) NOT NULL,
    affected_sessions INT NOT NULL DEFAULT 0
);

CREATE INDEX account_activity_time ON account_activity (occurred_at);
