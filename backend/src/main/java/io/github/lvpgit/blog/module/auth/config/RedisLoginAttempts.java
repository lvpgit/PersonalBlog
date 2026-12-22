package io.github.lvpgit.blog.module.auth.config;

import java.util.List;

import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;

@Component
@Profile("!test")
final class RedisLoginAttempts implements LoginAttempts {
    private static final RedisScript<Long> SCRIPT =
            RedisScript.of(new ClassPathResource("lua/login-attempts.lua"), Long.class);
    private static final List<String> KEYS = List.of(
            "personal-blog:{login}:recent", "personal-blog:{login}:accounts", "personal-blog:{login}:deadlines");
    private final StringRedisTemplate redis;

    RedisLoginAttempts(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @Override
    public long reserve(String username, String id) {
        return redis.execute(SCRIPT, KEYS, username, id, "reserve");
    }

    @Override
    public boolean finish(String username, String id, int status) {
        String result = switch (status) {
            case 204 -> "success";
            case 401 -> "failure";
            default -> "release";
        };
        return redis.execute(SCRIPT, KEYS, username, id, result) == 1;
    }
}
