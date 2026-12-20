package io.github.lvpgit.blog.dto;

public record RevisionSummary(long id, Long publishedAt, String title, String project, String projectName,
                              String seriesId, String seriesName) {}
