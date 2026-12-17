package io.github.lvpgit.blog.dto;

import java.util.List;

import io.github.lvpgit.blog.entity.Article;

public record ArticleEntry(Article published, Article draft, Long changedAt) {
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
