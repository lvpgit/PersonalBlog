package io.github.lvpgit.blog.module.system.dto;

import java.util.List;

import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.project.entity.Project;
import io.github.lvpgit.blog.module.system.entity.Profile;

public record Samples(Profile profile, List<Project> projects, String featuredId, List<Article> articles) {}
