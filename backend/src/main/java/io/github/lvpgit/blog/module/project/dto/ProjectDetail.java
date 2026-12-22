package io.github.lvpgit.blog.module.project.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.module.project.entity.Project;

public record ProjectDetail(@JsonUnwrapped Project project, List<ArticleLink> records) {
    public record Counts(String id, long total, long published) {}
}
