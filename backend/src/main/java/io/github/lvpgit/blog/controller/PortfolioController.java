package io.github.lvpgit.blog.controller;

import java.util.List;

import io.github.lvpgit.blog.dto.ArticleLink;
import io.github.lvpgit.blog.dto.PortfolioView;
import io.github.lvpgit.blog.dto.ProjectDetail;
import io.github.lvpgit.blog.entity.Profile;
import io.github.lvpgit.blog.entity.Project;
import io.github.lvpgit.blog.entity.SiteSetting;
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

    record ProfileEdit(long revision, @Valid @NotNull Profile profile) {}
    record SiteEdit(long revision, @Valid @NotNull SiteSetting site, String featuredId) {}
    record ProjectEdit(long revision, @Valid @NotNull Project project, boolean featured, Integer publishedCount) {}
    record ProjectOrder(long revision, @NotNull List<@NotNull String> ids) {}

    @GetMapping("/api/portfolio")
    PortfolioView view() {
        return portfolio.view();
    }

    @GetMapping("/api/projects/{id}")
    ProjectDetail project(@PathVariable String id) {
        return portfolio.project(id);
    }

    @GetMapping("/api/admin/projects/{id}/records")
    List<ArticleLink> previewRecords(@PathVariable String id) {
        return portfolio.previewRecords(id);
    }

    @GetMapping("/api/admin/portfolio")
    PortfolioView manage() {
        return portfolio.manage();
    }

    @PutMapping("/api/admin/profile")
    PortfolioView saveProfile(@Valid @RequestBody ProfileEdit edit) {
        return portfolio.saveProfile(edit.profile(), edit.revision());
    }

    @PutMapping("/api/admin/site")
    PortfolioView saveSite(@Valid @RequestBody SiteEdit edit) {
        return portfolio.saveSite(edit.site(), edit.featuredId(), edit.revision());
    }

    @PutMapping("/api/admin/projects")
    PortfolioView saveProject(@Valid @RequestBody ProjectEdit edit) {
        return portfolio.saveProject(edit.project(), edit.featured(), edit.revision(), edit.publishedCount());
    }

    @PutMapping("/api/admin/projects/order")
    PortfolioView reorder(@Valid @RequestBody ProjectOrder order) {
        return portfolio.reorder(order.ids(), order.revision());
    }

    @DeleteMapping("/api/admin/projects/{id}")
    PortfolioView deleteProject(@PathVariable String id, @RequestParam long revision) {
        return portfolio.deleteProject(id, revision);
    }
}
