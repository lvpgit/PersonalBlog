package io.github.lvpgit.blog.dto;

import java.util.List;

import io.github.lvpgit.blog.entity.Article;
import io.github.lvpgit.blog.entity.Profile;
import io.github.lvpgit.blog.entity.Project;

public record Samples(Profile profile, List<Project> projects, String featuredId, List<Article> articles) {}
