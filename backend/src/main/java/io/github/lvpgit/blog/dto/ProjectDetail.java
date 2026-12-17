package io.github.lvpgit.blog.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import io.github.lvpgit.blog.entity.Project;

public record ProjectDetail(@JsonUnwrapped Project project, List<ArticleLink> records) {}
