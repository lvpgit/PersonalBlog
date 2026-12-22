package io.github.lvpgit.blog.module.auth.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

import jakarta.servlet.http.HttpSession;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.stereotype.Service;

@Service
public class LoginSessions {
    private static final String LOGIN_AT = "blog.loginAt";
    private static final String BROWSER = "blog.browser";
    private static final String OS = "blog.os";

    private final SessionRegistry registry;
    private final SessionRepository<?> sessions;

    public LoginSessions(SessionRegistry registry, SessionRepository<?> sessions) {
        this.registry = registry;
        this.sessions = sessions;
    }

    public record Device(String id, String browser, String os, Instant loginAt, Instant lastActiveAt, boolean current) {}

    public void record(HttpSession session, AccountEvent login) {
        session.setAttribute(LOGIN_AT, Instant.now());
        session.setAttribute(BROWSER, login.browser());
        session.setAttribute(OS, login.os());
    }

    public List<Device> list(Object author, String currentId) {
        return registry.getAllSessions(author, false).stream()
                .map(info -> sessions.findById(info.getSessionId()))
                .filter(Objects::nonNull)
                .map(session -> device(session, currentId))
                .sorted(Comparator.comparing(Device::current).reversed()
                        .thenComparing(Device::lastActiveAt, Comparator.reverseOrder()))
                .toList();
    }

    private Device device(Session session, String currentId) {
        boolean current = session.getId().equals(currentId);
        return new Device(reference(session.getId()), session.getAttribute(BROWSER), session.getAttribute(OS),
                session.getAttribute(LOGIN_AT), current ? Instant.now() : session.getLastAccessedTime(), current);
    }

    // 只对当前作者的其他有效会话执行操作。浏览器拿到的标识不能用作登录 Cookie。
    private Stream<SessionInformation> others(Object author, String currentId) {
        return registry.getAllSessions(author, false).stream().filter(s -> !s.getSessionId().equals(currentId));
    }

    public boolean revoke(Object author, String currentId, String deviceId) {
        var target = others(author, currentId).filter(s -> reference(s.getSessionId()).equals(deviceId)).findFirst();
        target.ifPresent(SessionInformation::expireNow);
        return target.isPresent();
    }

    public int revokeOthers(Object author, String currentId) {
        var targets = others(author, currentId).toList();
        targets.forEach(SessionInformation::expireNow);
        return targets.size();
    }

    public void revokeAll(Object author) {
        registry.getAllSessions(author, false).forEach(SessionInformation::expireNow);
    }

    private static String reference(String sessionId) {
        try {
            var sha256 = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(sha256.digest(sessionId.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
