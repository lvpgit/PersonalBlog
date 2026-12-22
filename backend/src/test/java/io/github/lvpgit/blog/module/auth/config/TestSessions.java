package io.github.lvpgit.blog.module.auth.config;

import java.time.Clock;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.core.session.SessionRegistryImpl;
import org.springframework.security.web.session.HttpSessionEventPublisher;

// H2 测试不连接外部服务。共享会话由双实例测试覆盖。
@Configuration(proxyBeanMethods = false)
@Profile("test")
class TestSessions {
    @Bean
    LoginAttempts loginAttempts() {
        return new TestLoginAttempts(Clock.systemUTC());
    }

    @Bean
    SessionRegistry sessions() {
        return new SessionRegistryImpl();
    }

    @Bean
    HttpSessionEventPublisher sessionEvents() {
        return new HttpSessionEventPublisher();
    }
}
