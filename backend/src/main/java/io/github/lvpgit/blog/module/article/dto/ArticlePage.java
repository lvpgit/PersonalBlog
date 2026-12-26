package io.github.lvpgit.blog.module.article.dto;

import java.util.List;

import io.github.lvpgit.blog.module.article.entity.Article;

public record ArticlePage(List<Article> items, long total, int page, int pageSize) {
    public record TagCount(String name, long total) {}
}
