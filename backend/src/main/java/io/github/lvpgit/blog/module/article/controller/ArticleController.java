package io.github.lvpgit.blog.module.article.controller;

import java.util.List;
import java.util.Map;

import io.github.lvpgit.blog.module.article.dto.ArticleArchive;
import io.github.lvpgit.blog.module.article.dto.ArticleDetail;
import io.github.lvpgit.blog.module.article.dto.ArticleEntry;
import io.github.lvpgit.blog.module.article.dto.ArticlePage;
import io.github.lvpgit.blog.module.article.dto.LinkSource;
import io.github.lvpgit.blog.module.article.dto.RevisionSummary;
import io.github.lvpgit.blog.module.article.dto.Sitemap;
import io.github.lvpgit.blog.module.article.dto.StudioPage;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.service.ArticleService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
public class ArticleController {
    private static final String TYPES = "(featured|notes|projects)?";
    private final ArticleService articles;

    ArticleController(ArticleService articles) {
        this.articles = articles;
    }

    @GetMapping("/api/articles")
    List<Article> published(@RequestParam(defaultValue = "") @Size(max = 100) String q) {
        return articles.published(q);
    }

    @GetMapping("/api/feed")
    ArticlePage page(@RequestParam(defaultValue = "1") @Positive int page,
                     @RequestParam(defaultValue = "") @Pattern(regexp = TYPES) String type,
                     @RequestParam(defaultValue = "") @Size(max = 64) String tag,
                     @RequestParam(defaultValue = "") @Size(max = 100) String q) {
        return articles.page(page, type, tag, q);
    }

    @GetMapping("/api/feed/tags")
    List<ArticlePage.TagCount> tags(@RequestParam(defaultValue = "") @Pattern(regexp = TYPES) String type,
                                    @RequestParam(defaultValue = "") @Size(max = 100) String q) {
        return articles.tagCounts(type, q);
    }

    @GetMapping("/api/feed/recent")
    List<Article> recent(@RequestParam(defaultValue = "false") boolean featuredFirst) {
        return articles.recent(featuredFirst);
    }

    @GetMapping("/api/feed/sitemap")
    Sitemap sitemap() {
        return articles.sitemap();
    }

    @GetMapping("/api/feed/archive")
    ArticleArchive archive(@RequestParam(required = false) Integer year) {
        return articles.archive(year);
    }

    @GetMapping("/api/feed/projects")
    Map<String, Long> projectCounts() {
        return articles.projectCounts();
    }

    @GetMapping("/api/articles/{id}")
    ArticleDetail detail(@PathVariable String id) {
        return articles.detail(id);
    }

    @GetMapping("/api/admin/articles")
    StudioPage list(@RequestParam(defaultValue = "1") @Positive int page,
                    @RequestParam(defaultValue = "all") @Pattern(regexp = "all|draft|scheduled|published|withdrawn|trash") String status,
                    @RequestParam(defaultValue = "") @Size(max = 64) String project,
                    @RequestParam(defaultValue = "") @Size(max = 64) String series,
                    @RequestParam(defaultValue = "") @Size(max = 64) String tag,
                    @RequestParam(defaultValue = "") @Size(max = 120) String q,
                    @RequestParam(defaultValue = "changed") @Pattern(regexp = "changed|old|published|views") String sort) {
        return articles.list(page, new StudioPage.Filter(status, project, series, tag, q.strip(), sort));
    }

    @GetMapping("/api/admin/links/sources")
    List<LinkSource> linkSources(@RequestParam(required = false) @Size(min = 1, max = 16)
                                 List<@Pattern(regexp = "[a-z0-9-]{1,64}") String> ids) {
        return articles.linkSources(ids);
    }

    record LinkCheck(@NotNull @Size(min = 1, max = 100)
                     List<@NotNull @Pattern(regexp = "/(articles|projects|series)/[a-z0-9-]{1,64}") String> paths) {}

    @PostMapping("/api/admin/links/check")
    Map<String, String> checkLinks(@Valid @RequestBody LinkCheck request) {
        return articles.checkLinks(request.paths());
    }

    @GetMapping("/api/admin/articles/{id}")
    ArticleEntry edit(@PathVariable String id) {
        return articles.edit(id);
    }

    @GetMapping("/api/admin/articles/{id}/versions")
    List<RevisionSummary> history(@PathVariable String id,
                                  @RequestParam(defaultValue = "false") boolean includeDrafts) {
        return articles.history(id, includeDrafts);
    }

    @GetMapping("/api/admin/articles/{id}/versions/{revisionId}")
    Article revision(@PathVariable String id, @PathVariable long revisionId) {
        return articles.revision(id, revisionId);
    }

    record Restore(@NotNull Long version, Boolean replaceDraft) {}

    @PostMapping("/api/admin/articles/{id}/versions/{revisionId}/restore")
    ArticleEntry restore(@PathVariable String id, @PathVariable long revisionId,
                         @Valid @RequestBody Restore request) {
        return articles.restore(id, revisionId, request.version(), Boolean.TRUE.equals(request.replaceDraft()));
    }

    record Save(@NotNull @Valid Article article, boolean publish, Long version,
                Boolean projectHidden, Boolean automatic) {}

    @PutMapping("/api/admin/articles")
    ArticleEntry save(@Valid @RequestBody Save request) {
        return articles.save(request.article(), request.publish(), request.version(), request.projectHidden(),
                Boolean.TRUE.equals(request.automatic()));
    }

    record Schedule(@NotNull @Valid Article article, Long version, @NotNull Long scheduledAt) {}

    @PutMapping("/api/admin/articles/schedule")
    ArticleEntry schedule(@Valid @RequestBody Schedule request) {
        return articles.schedule(request.article(), request.version(), request.scheduledAt());
    }

    record Edit(@NotNull ArticleService.Action action, long version) {}

    @PostMapping("/api/admin/articles/{id}/actions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void manage(@PathVariable String id, @Valid @RequestBody Edit request) {
        articles.manage(id, request.action(), request.version());
    }
}
