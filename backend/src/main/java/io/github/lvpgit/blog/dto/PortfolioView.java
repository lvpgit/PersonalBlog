package io.github.lvpgit.blog.dto;

import java.util.List;

import io.github.lvpgit.blog.entity.Portfolio;
import io.github.lvpgit.blog.entity.Project;

public record PortfolioView(long revision, Portfolio.Profile profile, List<Project> projects, String featuredId) {}
