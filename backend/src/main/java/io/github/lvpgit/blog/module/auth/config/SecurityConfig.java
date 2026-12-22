package io.github.lvpgit.blog.module.auth.config;

import io.github.lvpgit.blog.module.auth.service.AccountEvent;
import io.github.lvpgit.blog.module.auth.service.AdminService;
import io.github.lvpgit.blog.module.auth.service.LoginSessions;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.RequestDispatcher;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.security.SpringSessionBackedSessionRegistry;

import static io.github.lvpgit.blog.module.auth.entity.AccountActivity.Type.LOGIN_SUCCESS;
import static io.github.lvpgit.blog.module.auth.entity.AccountActivity.Type.LOGOUT;

@Configuration(proxyBeanMethods = false)
class SecurityConfig {
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    SessionRegistry sessions(FindByIndexNameSessionRepository<?> repository) {
        return new SpringSessionBackedSessionRegistry<>(repository);
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, AdminService admin, SessionRegistry sessions,
                                 LoginAttempts attempts, LoginSessions logins, ApplicationEventPublisher events,
                                 @Value("${server.servlet.session.cookie.name}") String sessionCookie) throws Exception {
        return http.authorizeHttpRequests(auth -> auth
                        // 仅保留容器内部的 5xx，避免依赖故障被误判为登录过期。
                        .requestMatchers(req -> req.getDispatcherType() == DispatcherType.ERROR
                                && req.getAttribute(RequestDispatcher.ERROR_STATUS_CODE) instanceof Integer status
                                && status >= 500).permitAll()
                        .requestMatchers(EndpointRequest.to("health", "metrics")).permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/session", "/api/articles", "/api/articles/*",
                                "/api/feed", "/api/feed/*", "/api/portfolio", "/api/projects/*", "/api/series/*", "/api/media/*").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/views").permitAll()
                        .requestMatchers("/api/admin/**").hasRole("AUTHOR")
                        .anyRequest().denyAll())
                // 公开计数只接收 JSON，不使用作者权限，也不创建访客会话。
                .csrf(csrf -> csrf.ignoringRequestMatchers("/api/views"))
                .addFilterBefore(new LoginThrottle(attempts, events), UsernamePasswordAuthenticationFilter.class)
                .formLogin(login -> login.loginProcessingUrl("/api/login")
                        .successHandler((req, res, auth) -> {
                            admin.recordLogin();
                            var loginEvent = AccountEvent.from(LOGIN_SUCCESS, req);
                            logins.record(req.getSession(), loginEvent);
                            events.publishEvent(loginEvent);
                            res.setStatus(204);
                        })
                        .failureHandler((req, res, error) -> res.setStatus(401)))
                .sessionManagement(s -> s.maximumSessions(-1).sessionRegistry(sessions)
                        .expiredSessionStrategy(event -> event.getResponse().setStatus(401)))
                .logout(logout -> logout.logoutUrl("/api/logout").deleteCookies(sessionCookie)
                        .logoutSuccessHandler((req, res, auth) -> {
                            if (auth != null) events.publishEvent(AccountEvent.from(LOGOUT, req));
                            res.setStatus(204);
                        }))
                .exceptionHandling(errors -> errors.authenticationEntryPoint((req, res, error) -> res.setStatus(401)))
                .requestCache(cache -> cache.disable())
                .build();
    }
}
