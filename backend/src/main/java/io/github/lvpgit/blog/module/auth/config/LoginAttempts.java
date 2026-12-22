package io.github.lvpgit.blog.module.auth.config;

interface LoginAttempts {
    // 放行时返回 0，否则返回 Retry-After 的秒数。
    long reserve(String username, String id);

    // 仅当本次失败触发冷却时返回 true。
    boolean finish(String username, String id, int status);
}
