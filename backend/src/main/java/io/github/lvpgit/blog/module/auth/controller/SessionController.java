package io.github.lvpgit.blog.module.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SessionController {
    record Session(boolean authenticated, String csrfToken) {}

    @GetMapping("/api/session")
    Session session(HttpServletRequest request, CsrfToken csrf) {
        return new Session(request.isUserInRole("AUTHOR"), csrf.getToken());
    }
}
