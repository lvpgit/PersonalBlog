package io.github.lvpgit.blog.module.article.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record LinkSource(String id, String title, String project, String seriesId, long changedAt, String body) {}
