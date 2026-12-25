package io.github.lvpgit.blog.common.sql;

public final class ArticleVisibility {
    public static final String PUBLISHED = "draft = FALSE AND withdrawn = FALSE AND purge_at IS NULL";
    public static final String VISIBLE = PUBLISHED + " AND NOT EXISTS (SELECT 1 FROM project p WHERE p.id = article.project AND p.hidden = TRUE)";

    private ArticleVisibility() {}
}
