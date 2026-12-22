package io.github.lvpgit.blog.module.auth.config;

import java.io.IOException;
import java.util.Objects;
import java.util.UUID;

import io.github.lvpgit.blog.module.auth.service.AccountEvent;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import static io.github.lvpgit.blog.module.auth.entity.AccountActivity.Type.LOGIN_FAILED;
import static io.github.lvpgit.blog.module.auth.entity.AccountActivity.Type.LOGIN_LIMITED;

final class LoginThrottle extends OncePerRequestFilter {
    private static final PathPatternRequestMatcher LOGIN = PathPatternRequestMatcher.pathPattern(HttpMethod.POST, "/api/login");
    private final LoginAttempts attempts;
    private final ApplicationEventPublisher events;

    LoginThrottle(LoginAttempts attempts, ApplicationEventPublisher events) {
        this.attempts = attempts;
        this.events = events;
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
        String id = UUID.randomUUID().toString();
        long wait = attempts.reserve(name, id);
        if (wait > 0) {
            response.setStatus(429);
            response.setHeader("Retry-After", Long.toString(wait));
            return;
        }
        boolean limited;
        try {
            chain.doFilter(request, response);
        } finally {
            limited = attempts.finish(name, id, response.getStatus());
        }
        if (response.getStatus() == 401) {
            events.publishEvent(AccountEvent.from(limited ? LOGIN_LIMITED : LOGIN_FAILED, request));
        }
    }
}
