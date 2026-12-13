package io.github.lvpgit.blog.controller;

import io.github.lvpgit.blog.dto.PortfolioView;
import io.github.lvpgit.blog.entity.Portfolio;
import io.github.lvpgit.blog.entity.Project;
import io.github.lvpgit.blog.service.PortfolioService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.web.bind.annotation.*;

@RestController
public class PortfolioController {
    private final PortfolioService portfolio;

    PortfolioController(PortfolioService portfolio) {
        this.portfolio = portfolio;
    }

    record ProfileEdit(long revision, @Valid @NotNull Portfolio.Profile profile) {}
    record ProjectEdit(long revision, @Valid @NotNull Project project, boolean featured) {}

    @GetMapping("/api/portfolio")
    PortfolioView view() {
        return portfolio.view();
    }

    @PutMapping("/api/admin/profile")
    PortfolioView saveProfile(@Valid @RequestBody ProfileEdit edit) {
        return portfolio.saveProfile(edit.profile(), edit.revision());
    }

    @PutMapping("/api/admin/projects")
    PortfolioView saveProject(@Valid @RequestBody ProjectEdit edit) {
        return portfolio.saveProject(edit.project(), edit.featured(), edit.revision());
    }
}
