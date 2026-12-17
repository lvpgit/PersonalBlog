package io.github.lvpgit.blog.dto;

import java.util.List;

import io.github.lvpgit.blog.entity.Article;

public record ArticlePage(List<Article> items, long total, int page, int pageSize) {}
