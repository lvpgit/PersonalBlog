package io.github.lvpgit.blog.module.article.dto;

import java.time.LocalDate;
import java.util.List;

import io.github.lvpgit.blog.common.dto.ArticleLink;

public record SeriesDetail(String id, String name, String summary, List<Chapter> chapters) {
    public record Chapter(String id, String title, LocalDate date, String summary) {}
    public record Summary(String id, String name, String summary, long total, LocalDate latest) {}
    public record Position(String name, int number, int total) {}
    public record Navigation(Position series, ArticleLink previous, ArticleLink next) {}
}
