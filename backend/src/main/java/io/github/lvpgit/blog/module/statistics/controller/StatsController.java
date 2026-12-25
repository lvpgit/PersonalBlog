package io.github.lvpgit.blog.module.statistics.controller;

import java.security.Principal;

import io.github.lvpgit.blog.module.statistics.dto.StatsOverview;
import io.github.lvpgit.blog.module.statistics.service.StatsService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
public class StatsController {
    private final StatsService stats;

    StatsController(StatsService stats) {
        this.stats = stats;
    }

    record PageView(
            @NotNull @Pattern(regexp = "/(?:about|archive|(?:articles|projects|series)(?:/[a-z0-9-]{1,64})?)?") String path,
            @Pattern(regexp = "[0-9a-f]{32}") String visitor) {}

    @PostMapping(value = "/api/views", consumes = "application/json")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void view(@Valid @RequestBody PageView view, Principal author, HttpServletResponse response) {
        if (author != null) return;
        var recorded = stats.view(view.path(), view.visitor());
        if (recorded != null) response.setHeader("X-Visitor-Day", recorded.toString());
    }

    @GetMapping("/api/admin/stats")
    StatsOverview overview(@RequestParam(defaultValue = "7") int days) {
        return stats.overview(days);
    }
}
