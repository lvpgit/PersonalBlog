package io.github.lvpgit.blog.module.article.dto;

public record RevisionSummary(long id, Long publishedAt, Long savedAt, String title,
                              String project, String projectName, String seriesId, String seriesName) {}
