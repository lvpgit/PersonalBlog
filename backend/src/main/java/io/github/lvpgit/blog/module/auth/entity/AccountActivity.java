package io.github.lvpgit.blog.module.auth.entity;

import java.time.Instant;

public record AccountActivity(long id, Instant occurredAt, Type type, String browser, String os, int affectedSessions) {
    public enum Type {
        LOGIN_SUCCESS, LOGIN_FAILED, LOGIN_LIMITED, LOGOUT, PASSWORD_CHANGED, SESSION_REVOKED, OTHERS_REVOKED
    }
}
