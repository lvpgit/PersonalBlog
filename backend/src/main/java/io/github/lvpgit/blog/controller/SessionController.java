package io.github.lvpgit.blog.controller;

import java.security.Principal;

import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SessionController {
    record Session(boolean authenticated, String csrfToken) {}

    @GetMapping("/api/session")
    Session session(Principal author, CsrfToken csrf) {
        return new Session(author != null, csrf.getToken());
    }
}
