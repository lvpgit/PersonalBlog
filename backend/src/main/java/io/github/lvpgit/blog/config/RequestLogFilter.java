package io.github.lvpgit.blog.config;

import java.io.IOException;
import java.time.Duration;
import java.util.Arrays;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.filter.ServerHttpObservationFilter;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 2)
class RequestLogFilter extends OncePerRequestFilter {
    private static final Logger log = LoggerFactory.getLogger(RequestLogFilter.class);
    private final long slowMillis;

    RequestLogFilter(@Value("${blog.slow-request}") Duration slowRequest) {
        slowMillis = slowRequest.toMillis();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        // 登录、退出由 Spring Security 直接处理，没有 MVC 路由模板。
        String path = request.getServletPath();
        if ("/api/login".equals(path) || "/api/logout".equals(path)) {
            ServerHttpObservationFilter.findObservationContext(request).ifPresent(ctx -> ctx.setPathPattern(path));
        }
        String id = UUID.randomUUID().toString();
        response.setHeader("X-Request-Id", id);
        long start = System.nanoTime();
        try (var ignored = MDC.putCloseable("requestId", id)) {
            try {
                chain.doFilter(request, response);
            } catch (Exception error) {
                var cause = NestedExceptionUtils.getMostSpecificCause(error);
                var trace = cause.getStackTrace();
                var source = Arrays.stream(trace)
                        .filter(frame -> frame.getClassName().startsWith("io.github.lvpgit.blog.module.") && frame.getLineNumber() > 0)
                        .findFirst().orElse(trace.length == 0 ? null : trace[0]);
                log.error("请求异常 {} {} {}ms 异常={} 位置={}", request.getMethod(), route(request),
                        elapsed(start), cause.getClass().getName(), source);
                throw error;
            }
            long millis = elapsed(start);
            int status = response.getStatus();
            if (status >= 500) {
                log.error("请求失败 {} {} {} {}ms", request.getMethod(), route(request), status, millis);
            } else if (millis >= slowMillis) {
                log.warn("慢请求 {} {} {} {}ms", request.getMethod(), route(request), status, millis);
            }
        }
    }

    private static long elapsed(long start) {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
    }

    private static String route(HttpServletRequest request) {
        return ServerHttpObservationFilter.findObservationContext(request)
                .map(context -> context.getPathPattern()).orElse("UNKNOWN");
    }
}
