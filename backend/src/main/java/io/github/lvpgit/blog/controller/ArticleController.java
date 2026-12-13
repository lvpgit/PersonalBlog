package io.github.lvpgit.blog.controller;

import java.util.List;
import java.util.Map;

import io.github.lvpgit.blog.dto.ArticleEntry;
import io.github.lvpgit.blog.entity.Article;
import io.github.lvpgit.blog.service.ArticleService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.*;

@RestController
public class ArticleController {
    private final ArticleService articles;

    ArticleController(ArticleService articles) {
        this.articles = articles;
    }

    @GetMapping("/api/articles")
    List<Article> published(@RequestParam(defaultValue = "") @Size(max = 100) String q) {
        return articles.published(q);
    }

    @GetMapping("/api/articles/{id}")
    Article detail(@PathVariable String id) {
        return articles.detail(id);
    }

    @GetMapping("/api/admin/articles")
    Map<String, ArticleEntry> list() {
        return articles.list();
    }

    @GetMapping("/api/admin/articles/{id}")
    ArticleEntry edit(@PathVariable String id) {
        return articles.edit(id);
    }

    record Save(@NotNull @Valid Article article, boolean publish, Long version) {}

    @PutMapping("/api/admin/articles")
    ArticleEntry save(@Valid @RequestBody Save request) {
        return articles.save(request.article(), request.publish(), request.version());
    }
}
