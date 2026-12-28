package io.github.lvpgit.blog.module.article.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.github.lvpgit.blog.module.article.entity.Article;

public record ArticleEntry(Article published, Article draft, Long changedAt) {
    // 已有较新的草稿时，仍能核对巡检所指的发布稿。
    @JsonProperty
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public Long publishedVersion() {
        return published == null ? null : published.changedAt;
    }

    @JsonProperty
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public Integer seriesPosition() {
        return published == null || published.seriesId == null ? null : published.seriesPosition;
    }

    public static ArticleEntry from(List<Article> versions) {
        Article published = null, draft = null;
        Long changedAt = null;
        for (var article : versions) {
            if (article.draft) draft = article;
            else published = article;
            if (changedAt == null || article.changedAt > changedAt) changedAt = article.changedAt;
        }
        return new ArticleEntry(published, draft, changedAt);
    }
}
