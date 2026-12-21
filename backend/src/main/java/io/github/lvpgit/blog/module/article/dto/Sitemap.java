package io.github.lvpgit.blog.module.article.dto;

import java.util.List;

public record Sitemap(List<String> projects, List<String> series, List<Page> articles, int articlePages) {
    public record Page(String id, int year, Long modifiedAt) {}
}
