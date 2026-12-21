package io.github.lvpgit.blog.module.auth.config;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.Objects;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

final class LoginThrottle extends OncePerRequestFilter {
    private static final PathPatternRequestMatcher LOGIN = PathPatternRequestMatcher.pathPattern(HttpMethod.POST, "/api/login");
    private static final int LIMIT = 5;
    private static final long WINDOW = Duration.ofMinutes(5).toMillis();
    private static final long COOLDOWN = Duration.ofMinutes(1).toMillis();

    // 按提交的账号计数，Nuxt 代理后的请求共用回环地址。不同账号的记录总量有上限。
    private final LinkedHashMap<String, Attempts> attempts = new LinkedHashMap<>(16, 0.75f, true);
    private final Clock clock;

    LoginThrottle(Clock clock) {
        this.clock = clock;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !LOGIN.matches(request);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String name = Objects.toString(request.getParameter("username"), "").trim();
        if (name.codePointCount(0, name.length()) > 64) {
            response.setStatus(401);
            return;
        }
        var account = attemptsFor(name);
        long wait = account.start(clock.millis());
        if (wait > 0) {
            response.setStatus(429);
            response.setHeader("Retry-After", Long.toString(wait));
            return;
        }
        try {
            chain.doFilter(request, response);
        } finally {
            account.finish(clock.millis(), response.getStatus());
        }
    }

    private synchronized Attempts attemptsFor(String name) {
        var account = attempts.computeIfAbsent(name, key -> new Attempts());
        if (attempts.size() > 256) attempts.pollFirstEntry();
        return account;
    }

    private static final class Attempts {
        private final ArrayDeque<Long> failures = new ArrayDeque<>();
        private int pending;
        private long blockedUntil;

        // 校验前预留名额，密码校验本身不持锁。
        synchronized long start(long now) {
            if (now < blockedUntil) return Math.ceilDiv(blockedUntil - now, 1000);
            while (!failures.isEmpty() && failures.getFirst() <= now - WINDOW) failures.removeFirst();
            if (pending + failures.size() >= LIMIT) return 1;
            pending++;
            return 0;
        }

        synchronized void finish(long now, int status) {
            pending--;
            if (status == 204) failures.clear();
            if (status == 401) {
                failures.addLast(now);
                if (failures.size() == LIMIT) {
                    blockedUntil = now + COOLDOWN;
                    failures.clear();
                }
            }
        }
    }
}
