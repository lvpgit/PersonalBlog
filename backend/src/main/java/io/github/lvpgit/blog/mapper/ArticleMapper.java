package io.github.lvpgit.blog.mapper;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.github.lvpgit.blog.dto.ArticleArchive;
import io.github.lvpgit.blog.dto.ArticleLink;
import io.github.lvpgit.blog.dto.ArticlePage;
import io.github.lvpgit.blog.dto.RssFeed;
import io.github.lvpgit.blog.dto.Sitemap;
import io.github.lvpgit.blog.entity.Article;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.ResultMap;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ArticleMapper extends BaseMapper<Article> {
    int PAGE_SIZE = 10;
    String PUBLISHED = "draft = FALSE AND withdrawn = FALSE";
    String VISIBLE = PUBLISHED + " AND NOT EXISTS (SELECT 1 FROM project p WHERE p.id = article.project AND p.hidden = TRUE)";
    List<String> CHRONOLOGY = List.of("post_date", "changed_at", "id");

    private QueryWrapper<Article> visible() {
        return Wrappers.<Article>query().apply(VISIBLE);
    }

    private QueryWrapper<Article> summaries(QueryWrapper<Article> rows) {
        return rows.select(Article.class, field -> !field.getProperty().equals("body"));
    }

    private List<String> terms(String query) {
        return Arrays.stream(query.toLowerCase(Locale.ROOT).split("(?U)\\s+"))
                .filter(word -> !word.isEmpty()).distinct().toList();
    }

    private QueryWrapper<Article> matching(List<String> words) {
        var rows = visible();
        for (String word : words) {
            rows.apply("""
                    LOCATE({0}, LOWER(CONCAT_WS(' ', title, summary, tags, body,
                        (SELECT name FROM project WHERE project.id = article.project)))) > 0
                    """, word);
        }
        return rows;
    }

    default List<Article> publishedSummaries(String query) {
        return selectList(summaries(matching(terms(query))).orderByDesc(CHRONOLOGY));
    }

    default ArticlePage page(int page, String type, String tag, String query) {
        var words = terms(query);
        var rows = matching(words)
                .eq(type.equals("featured"), "featured", true)
                .isNull(type.equals("notes"), "project")
                .isNotNull(type.equals("projects"), "project")
                .apply(!tag.isEmpty(), "JSON_CONTAINS(tags, JSON_ARRAY({0}))", tag);
        long total = selectCount(rows);
        int current = (int) Math.min(page, Math.max(1, Math.ceilDiv(total, PAGE_SIZE)));
        long offset = (long) (current - 1) * PAGE_SIZE;
        var items = words.isEmpty()
                ? selectList(summaries(rows).orderByDesc("pinned").orderByDesc(CHRONOLOGY)
                        .last("LIMIT " + PAGE_SIZE + " OFFSET " + offset))
                : search(summaries(rows), words, PAGE_SIZE, offset);
        return new ArticlePage(items, total, current, PAGE_SIZE);
    }

    // 仅截取正文中首个命中词的上下文。字段和公开条件复用列表查询，搜索词始终绑定为参数。
    @Select("""
            <script>
            SELECT ${ew.sqlSelect},
                SUBSTRING(body, GREATEST(1, COALESCE(
                    <foreach collection="words" item="word" separator=",">
                        NULLIF(LOCATE(#{word}, LOWER(body)), 0)
                    </foreach>, NULL) - 56), 212) AS snippet
            FROM article ${ew.customSqlSegment}
            ORDER BY
                <foreach collection="words" item="word" separator=" + ">
                    CASE WHEN LOCATE(#{word}, LOWER(title)) > 0 THEN 5
                         WHEN LOCATE(#{word}, LOWER(tags)) > 0 THEN 3
                         WHEN LOCATE(#{word}, LOWER(summary)) > 0 THEN 1
                         ELSE 0 END
                </foreach> DESC, post_date DESC, changed_at DESC, id DESC
            LIMIT #{limit} OFFSET #{offset}
            </script>
            """)
    @ResultMap("mybatis-plus_Article")
    List<Article> search(@Param("ew") QueryWrapper<Article> rows, @Param("words") List<String> words,
                         @Param("limit") int limit, @Param("offset") long offset);

    default List<Article> recent(boolean featuredFirst) {
        return selectList(summaries(visible()).orderByDesc(featuredFirst, "featured")
                .orderByDesc(CHRONOLOGY).last(featuredFirst ? "LIMIT 4" : "LIMIT 3"));
    }

    // 置顶、精选也会更新 changed_at。订阅按首个发布版本排序，站点地图只看最后一次发布。
    @Select("SELECT id, title, summary, post_date,"
            + " (SELECT r.published_at FROM article_revision r WHERE r.article_row = article.row_id"
            + " ORDER BY r.id LIMIT 1) AS published_at FROM article WHERE " + VISIBLE
            + " ORDER BY post_date DESC, published_at DESC, id DESC LIMIT 20")
    List<RssFeed.Item> subscriptions();

    @Select("SELECT id, YEAR(post_date) AS yr,"
            + " (SELECT r.published_at FROM article_revision r WHERE r.article_row = article.row_id"
            + " ORDER BY r.id DESC LIMIT 1) AS modified_at FROM article WHERE " + VISIBLE
            + " ORDER BY post_date DESC, id DESC")
    List<Sitemap.Page> sitemap();

    @Select("SELECT YEAR(post_date) AS yr, COUNT(*) AS total FROM article WHERE " + VISIBLE
            + " GROUP BY YEAR(post_date) ORDER BY yr DESC")
    List<ArticleArchive.YearCount> years();

    @Select("SELECT id, title, post_date FROM article WHERE " + VISIBLE
            + " AND post_date >= #{start} AND post_date < #{end} ORDER BY post_date DESC, changed_at DESC, id DESC")
    List<ArticleLink> archive(LocalDate start, LocalDate end);

    @Select("SELECT COUNT(*) FROM article WHERE project = #{project} AND " + PUBLISHED)
    int publishedCount(String project);

    record ProjectCount(String project, long total) {}

    @Select("SELECT project, COUNT(*) AS total FROM article WHERE " + VISIBLE
            + " AND project IS NOT NULL GROUP BY project")
    List<ProjectCount> projectCounts();

    // 访客入口先校验项目可见性，作者可在公开前预览同一份发布记录。
    @Select("SELECT id, title, post_date FROM article WHERE " + PUBLISHED
            + " AND project = #{project} ORDER BY post_date, changed_at, id")
    List<ArticleLink> projectRecords(String project);

    @Select("SELECT COUNT(*) FROM article WHERE project = #{project} AND id = #{id} AND " + PUBLISHED)
    boolean hasRecord(String project, String id);

    @Select("SELECT id, title, post_date FROM article WHERE project = #{project} AND " + PUBLISHED
            + " AND id = (SELECT lead_article_id FROM project WHERE id = #{project} AND NOT hidden)")
    ArticleLink projectLead(String project);

    default ArticleLink neighbor(Article article, boolean next) {
        var row = selectOne(visible().select("id", "title", "post_date")
                .eq(article.project != null, "project", article.project)
                .isNull(article.project == null, "project")
                .apply("(post_date, changed_at, id) " + (next ? ">" : "<") + " ({0}, {1}, {2})",
                        article.date, article.changedAt, article.id)
                .orderBy(true, next, CHRONOLOGY).last("LIMIT 1"));
        return row == null ? null : new ArticleLink(row.id, row.title, row.date);
    }

    default Article published(String id) {
        return selectOne(visible().eq("id", id));
    }

    default List<Article> allSummaries() {
        return selectList(summaries(Wrappers.query()));
    }

    default List<Article> versions(String id, boolean forUpdate) {
        return selectList(Wrappers.<Article>query().eq("id", id).last(forUpdate, "FOR UPDATE"));
    }

    default boolean referencesPublishedImage(String url) {
        return exists(visible().apply("""
                row_id IN (SELECT article_row FROM article_image WHERE revision_id = 0 AND url = {0})
                """, url));
    }

    default void removeVersions(String id) {
        delete(Wrappers.<Article>query().eq("id", id));
    }

    default void detachProject(String id, boolean hidden) {
        update(Wrappers.<Article>update().eq("project", id).set("project", null)
                .setSql(hidden, "withdrawn = NOT draft")
                .setSql("changed_at = GREATEST(changed_at + 1, {0})", System.currentTimeMillis()));
    }
}
