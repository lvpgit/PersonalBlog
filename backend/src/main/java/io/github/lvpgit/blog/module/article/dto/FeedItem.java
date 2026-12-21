package io.github.lvpgit.blog.module.article.dto;

import java.time.LocalDate;

public record FeedItem(String id, String title, String summary, LocalDate date, Long publishedAt) {}
