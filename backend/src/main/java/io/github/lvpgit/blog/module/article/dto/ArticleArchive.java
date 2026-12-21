package io.github.lvpgit.blog.module.article.dto;

import java.util.List;

import io.github.lvpgit.blog.common.dto.ArticleLink;

public record ArticleArchive(List<YearCount> years, int year, List<ArticleLink> items) {
    public record YearCount(int year, long total) {}
}
