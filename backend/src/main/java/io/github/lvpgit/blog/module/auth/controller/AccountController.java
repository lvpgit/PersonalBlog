package io.github.lvpgit.blog.module.auth.controller;

import java.time.Instant;
import java.util.List;

import io.github.lvpgit.blog.module.auth.service.AccountActivityService;
import io.github.lvpgit.blog.module.auth.service.AccountEvent;
import io.github.lvpgit.blog.module.auth.service.AdminService;
import io.github.lvpgit.blog.module.auth.service.LoginSessions;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import static io.github.lvpgit.blog.module.auth.entity.AccountActivity.Type.*;

@RestController
@RequestMapping("/api/admin/account")
public class AccountController {
    private final AdminService admin;
    private final LoginSessions sessions;
    private final AccountActivityService activities;
    private final ApplicationEventPublisher events;

    AccountController(AdminService admin, LoginSessions sessions, AccountActivityService activities,
                      ApplicationEventPublisher events) {
        this.admin = admin;
        this.sessions = sessions;
        this.activities = activities;
        this.events = events;
    }

    record Account(String username, Instant lastLoginAt) {}
    record PasswordEdit(@NotNull String currentPassword, @NotNull String newPassword) {}

    @GetMapping
    Account account() {
        var user = admin.account();
        return new Account(user.username, user.lastLoginAt);
    }

    @GetMapping("/activity")
    AccountActivityService.Page activity(@RequestParam(required = false) Long before) {
        return activities.recent(before);
    }

    @GetMapping("/sessions")
    List<LoginSessions.Device> devices(Authentication author, HttpSession session) {
        return sessions.list(author.getPrincipal(), session.getId());
    }

    @DeleteMapping("/sessions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@PathVariable String id, Authentication author, HttpServletRequest request) {
        if (sessions.revoke(author.getPrincipal(), request.getSession().getId(), id)) {
            events.publishEvent(AccountEvent.from(SESSION_REVOKED, request, 1));
        }
    }

    @DeleteMapping("/sessions/others")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeOthers(Authentication author, HttpServletRequest request) {
        int count = sessions.revokeOthers(author.getPrincipal(), request.getSession().getId());
        if (count > 0) events.publishEvent(AccountEvent.from(OTHERS_REVOKED, request, count));
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@Valid @RequestBody PasswordEdit edit, Authentication author, HttpServletRequest request)
            throws ServletException {
        admin.changePassword(edit.currentPassword(), edit.newPassword());
        sessions.revokeAll(author.getPrincipal());
        request.logout();
        events.publishEvent(AccountEvent.from(PASSWORD_CHANGED, request));
    }
}
