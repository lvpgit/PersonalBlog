package io.github.lvpgit.blog.module.auth.controller;

import java.time.Instant;

import io.github.lvpgit.blog.module.auth.service.AdminService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/account")
public class AccountController {
    private final AdminService admin;
    private final SessionRegistry sessions;

    AccountController(AdminService admin, SessionRegistry sessions) {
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

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@Valid @RequestBody PasswordEdit edit, Authentication author, HttpServletRequest request)
            throws ServletException {
        admin.changePassword(edit.currentPassword(), edit.newPassword());
        sessions.getAllSessions(author.getPrincipal(), false).forEach(SessionInformation::expireNow);
        request.logout();
    }
}
