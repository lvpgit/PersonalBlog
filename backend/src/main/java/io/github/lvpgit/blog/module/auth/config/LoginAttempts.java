package io.github.lvpgit.blog.module.auth.config;

interface LoginAttempts {
    // 放行时返回 0，否则返回 Retry-After 的秒数。
    long reserve(String username, String id);

    void finish(String username, String id, int status);
}
