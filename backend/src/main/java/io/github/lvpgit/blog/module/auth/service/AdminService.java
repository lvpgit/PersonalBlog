package io.github.lvpgit.blog.module.auth.service;

import java.nio.charset.StandardCharsets;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.auth.entity.AdminUser;
import io.github.lvpgit.blog.module.auth.mapper.AdminUserMapper;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.*;

@Service
public class AdminService implements UserDetailsService {
    private final AdminUserMapper users;
    private final PasswordEncoder passwords;

    public AdminService(AdminUserMapper users, PasswordEncoder passwords) {
        this.users = users;
        this.passwords = passwords;
    }

    public void initialize(String username, String password) {
        if (account() != null) return;
        if (username.isBlank() || password.isBlank()) {
            throw new IllegalStateException("首次创建管理员时请配置 BLOG_ADMIN_USERNAME 和 BLOG_ADMIN_PASSWORD");
        }
        var user = new AdminUser();
        user.username = username;
        user.passwordHash = passwords.encode(password);
        users.insert(user);
    }

    public AdminUser account() {
        return users.selectById(1);
    }

    @Override
    public UserDetails loadUserByUsername(String username) {
        var user = account();
        if (user == null || !user.username.equals(username)) throw new UsernameNotFoundException("账号不存在");
        return User.withUsername(user.username).password(user.passwordHash).roles("AUTHOR").build();
    }

    public void recordLogin() {
        users.recordLogin();
    }

    public void changePassword(String current, String next) {
        var user = account();
        if (!passwords.matches(current, user.passwordHash)) {
            throw new ContentException(INVALID, "当前密码不正确。");
        }
        if (next.isBlank() || next.codePointCount(0, next.length()) < 12 || next.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ContentException(INVALID, "新密码至少 12 个字符，最多 72 个 UTF-8 字节。");
        }
        if (next.equals(current)) throw new ContentException(INVALID, "请使用与当前密码不同的新密码。");
        if (users.replacePassword(user.passwordHash, passwords.encode(next)) != 1) {
            throw new ContentException(CONFLICT, "密码已在其他页面修改，请重新登录。");
        }
    }
}
