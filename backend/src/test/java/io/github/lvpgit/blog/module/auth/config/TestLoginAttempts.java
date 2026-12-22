package io.github.lvpgit.blog.module.auth.config;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;

// 只供无 Redis 的 H2 测试使用。真实脚本由双实例测试覆盖。
final class TestLoginAttempts implements LoginAttempts {
    private final Map<String, Attempts> accounts = new HashMap<>();
    private final Clock clock;

    TestLoginAttempts(Clock clock) {
        this.clock = clock;
    }

    @Override
    public synchronized long reserve(String username, String id) {
        var account = accounts.computeIfAbsent(username, key -> new Attempts());
        long now = clock.millis();
        if (now < account.blockedUntil) return Math.ceilDiv(account.blockedUntil - now, 1000);
        while (!account.failures.isEmpty() && account.failures.getFirst() <= now - Duration.ofMinutes(5).toMillis()) {
            account.failures.removeFirst();
        }
        if (account.pending + account.failures.size() >= 5) return 1;
        account.pending++;
        return 0;
    }

    @Override
    public synchronized boolean finish(String username, String id, int status) {
        var account = accounts.get(username);
        account.pending--;
        if (status == 204) account.failures.clear();
        if (status == 401) {
            account.failures.addLast(clock.millis());
            if (account.failures.size() == 5) {
                account.blockedUntil = clock.millis() + Duration.ofMinutes(1).toMillis();
                account.failures.clear();
                return true;
            }
        }
        return false;
    }

    private static final class Attempts {
        final ArrayDeque<Long> failures = new ArrayDeque<>();
        int pending;
        long blockedUntil;
    }
}
