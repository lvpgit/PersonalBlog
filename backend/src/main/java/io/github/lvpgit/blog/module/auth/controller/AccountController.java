package io.github.lvpgit.blog.module.auth.controller;

import java.time.Instant;
import java.util.List;

import io.github.lvpgit.blog.module.auth.service.AdminService;
import io.github.lvpgit.blog.module.auth.service.LoginSessions;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/account")
public class AccountController {
    private final AdminService admin;
    private final LoginSessions sessions;

    AccountController(AdminService admin, LoginSessions sessions) {
        this.admin = admin;
        this.sessions = sessions;
    }

    record Account(String username, Instant lastLoginAt) {}
    record PasswordEdit(@NotNull String currentPassword, @NotNull String newPassword) {}

    @GetMapping
    Account account() {
        var user = admin.account();
        return new Account(user.username, user.lastLoginAt);
    }

    @GetMapping("/sessions")
    List<LoginSessions.Device> devices(Authentication author, HttpSession session) {
        return sessions.list(author.getPrincipal(), session.getId());
    }

    @DeleteMapping("/sessions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@PathVariable String id, Authentication author, HttpSession session) {
        sessions.revoke(author.getPrincipal(), session.getId(), id);
    }

    @DeleteMapping("/sessions/others")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeOthers(Authentication author, HttpSession session) {
        sessions.revokeOthers(author.getPrincipal(), session.getId());
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@Valid @RequestBody PasswordEdit edit, Authentication author, HttpServletRequest request)
            throws ServletException {
        admin.changePassword(edit.currentPassword(), edit.newPassword());
        sessions.revokeAll(author.getPrincipal());
        request.logout();
    }
}
