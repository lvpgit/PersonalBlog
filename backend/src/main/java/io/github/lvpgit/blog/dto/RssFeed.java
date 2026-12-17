package io.github.lvpgit.blog.dto;

import java.time.LocalDate;
import java.util.List;

import io.github.lvpgit.blog.entity.SiteSetting;

public record RssFeed(SiteSetting site, List<Item> items) {
    public record Item(String id, String title, String summary, LocalDate date, Long publishedAt) {}
}
