package io.github.lvpgit.blog.module.statistics.service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;

import org.springframework.context.annotation.Profile;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

@Component
@Profile("!test")
final class RedisDailyVisitors implements DailyVisitors {
    private final StringRedisTemplate redis;

    RedisDailyVisitors(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @Override
    public boolean firstVisit(LocalDate date, String visitor) {
        var midnight = date.plusDays(1).atStartOfDay(StatsService.ZONE).toInstant();
        var ttl = Duration.between(Instant.now(), midnight);
        if (ttl.toMillis() < 1) return false;
        return redis.opsForValue().setIfAbsent("personal-blog:uv:" + date + ":" + visitor, "1", ttl);
    }
}
