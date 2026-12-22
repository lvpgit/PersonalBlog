package io.github.lvpgit.blog.module.auth.config;

import java.time.Clock;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.MapSession;
import org.springframework.session.MapSessionRepository;
import org.springframework.session.PrincipalNameIndexResolver;
import org.springframework.session.Session;
import org.springframework.session.config.annotation.web.http.EnableSpringHttpSession;

// 离线测试沿用 Spring Session 的认证、设备信息和过期机制，仅将 Redis 换成内存。
@Configuration(proxyBeanMethods = false)
@EnableSpringHttpSession
@Profile("test")
class TestSessions {
    @Bean
    LoginAttempts loginAttempts() {
        return new TestLoginAttempts(Clock.systemUTC());
    }

    @Bean
    IndexedSessions sessionRepository() {
        return new IndexedSessions(new ConcurrentHashMap<>());
    }

    static class IndexedSessions extends MapSessionRepository implements FindByIndexNameSessionRepository<MapSession> {
        private final Map<String, Session> sessions;
        private final PrincipalNameIndexResolver<Session> index = new PrincipalNameIndexResolver<>();

        IndexedSessions(Map<String, Session> sessions) {
            super(sessions);
            this.sessions = sessions;
        }

        @Override
        public Map<String, MapSession> findByIndexNameAndIndexValue(String name, String value) {
            var matches = new HashMap<String, MapSession>();
            sessions.forEach((id, session) -> {
                if (!session.isExpired() && value.equals(index.resolveIndexesFor(session).get(name))) {
                    matches.put(id, new MapSession(session));
                }
            });
            return matches;
        }
    }
}
