package io.github.lvpgit.blog.mapper;

import java.util.List;
import java.util.Locale;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.github.lvpgit.blog.entity.Article;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ArticleMapper extends BaseMapper<Article> {
    private QueryWrapper<Article> summaries() {
        return Wrappers.<Article>query().select(Article.class, field -> !field.getProperty().equals("body"));
    }

    default List<Article> publishedSummaries(String query) {
        var rows = summaries().eq("draft", false).orderByDesc("post_date", "changed_at");
        if (!query.isBlank()) {
            for (String word : query.strip().toLowerCase(Locale.ROOT).split("\\s+")) {
                rows.apply("""
                        LOCATE({0}, LOWER(CONCAT_WS(' ', title, summary, tags, body,
                            (SELECT name FROM project WHERE project.id = article.project)))) > 0
                        """, word);
            }
        }
        return selectList(rows);
    }

    default Article published(String id) {
        return selectOne(Wrappers.<Article>query().eq("id", id).eq("draft", false));
    }

    default List<Article> allSummaries() {
        return selectList(summaries());
    }

    default List<Article> versions(String id, boolean forUpdate) {
        return selectList(Wrappers.<Article>query().eq("id", id).last(forUpdate, "FOR UPDATE"));
    }

    default boolean referencesPublishedImage(String url) {
        return exists(Wrappers.<Article>query().eq("draft", false).like("body", url));
    }
}
