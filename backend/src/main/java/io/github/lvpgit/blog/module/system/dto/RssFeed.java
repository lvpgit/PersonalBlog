package io.github.lvpgit.blog.module.system.dto;

import java.util.List;

import io.github.lvpgit.blog.module.article.dto.FeedItem;
import io.github.lvpgit.blog.module.system.entity.SiteSetting;

public record RssFeed(SiteSetting site, List<FeedItem> items) {}
