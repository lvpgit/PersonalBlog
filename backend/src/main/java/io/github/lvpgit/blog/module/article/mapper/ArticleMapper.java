package io.github.lvpgit.blog.module.article.mapper;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.common.sql.ArticleVisibility;
import io.github.lvpgit.blog.module.article.dto.ArticleArchive;
import io.github.lvpgit.blog.module.article.dto.ArticlePage;
import io.github.lvpgit.blog.module.article.dto.FeedItem;
import io.github.lvpgit.blog.module.article.dto.Sitemap;
import io.github.lvpgit.blog.module.article.entity.Article;
import org.apache.ibatis.annotations.Arg;
import org.apache.ibatis.annotations.ConstructorArgs;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface ArticleMapper extends BaseMapper<Article> {
    int PAGE_SIZE = 10;
    List<String> CHRONOLOGY = List.of("post_date", "changed_at", "id");

    private QueryWrapper<Article> visible() {
        return Wrappers.<Article>query().apply(ArticleVisibility.VISIBLE);
    }

    private QueryWrapper<Article> summaries(QueryWrapper<Article> rows) {
        return rows.select(Article.class, field -> !field.getProperty().equals("body"));
    }

    private List<String> terms(String query) {
        return Arrays.stream(query.toLowerCase(Locale.ROOT).split("(?U)\\s+"))
                .filter(word -> !word.isEmpty()).distinct().toList();
    }

    private QueryWrapper<Article> matching(List<String> words, String type) {
        var rows = visible().eq(type.equals("featured"), "featured", true)
                .isNull(type.equals("notes"), "project")
                .isNotNull(type.equals("projects"), "project");
        for (String word : words) {
            rows.apply("""
                    LOCATE({0}, LOWER(CONCAT_WS(' ', title, summary, tags, body,
                        (SELECT name FROM project WHERE project.id = article.project)))) > 0
                    """, word);
        }
        return rows;
    }

    default List<Article> publishedSummaries(String query) {
        return selectList(summaries(matching(terms(query), "")).orderByDesc(CHRONOLOGY));
    }

    default ArticlePage page(int page, String type, String tag, String query) {
        var words = terms(query);
        var rows = matching(words, type)
                .apply(!tag.isEmpty(), "JSON_CONTAINS(tags, JSON_ARRAY({0}))", tag);
        if (!words.isEmpty()) {
            var hits = search(summaries(rows), words, PAGE_SIZE, page);
            long total = hits.isEmpty() ? 0 : hits.getFirst().total();
            return new ArticlePage(hits.stream().map(SearchHit::article).toList(), total, currentPage(page, total), PAGE_SIZE);
        }
        long total = selectCount(rows);
        if (total == 0) return new ArticlePage(List.of(), 0, 1, PAGE_SIZE);
        int current = currentPage(page, total);
        long offset = (long) (current - 1) * PAGE_SIZE;
        var items = selectList(summaries(rows).orderByDesc("pinned").orderByDesc(CHRONOLOGY)
                .last("LIMIT " + PAGE_SIZE + " OFFSET " + offset));
        return new ArticlePage(items, total, current, PAGE_SIZE);
    }

    record TagGroup(List<String> tags, long total) {}

    default List<TagGroup> tagGroups(String type, String query) {
        return tagGroups(matching(terms(query), type));
    }

    // 先合并相同的标签组合。按字节区分大小写，与 JSON_CONTAINS 的精确匹配一致。
    @Select("SELECT tags, COUNT(*) AS total FROM article ${ew.customSqlSegment} GROUP BY tags, CAST(tags AS BINARY)")
    @ConstructorArgs({
            @Arg(name = "tags", column = "tags", javaType = List.class, typeHandler = Jackson3TypeHandler.class),
            @Arg(name = "total", column = "total", javaType = long.class)
    })
    List<TagGroup> tagGroups(@Param("ew") QueryWrapper<Article> rows);

    private int currentPage(int requested, long total) {
        return (int) Math.min(requested, Math.max(1, Math.ceilDiv(total, PAGE_SIZE)));
    }

    record SearchHit(Article article, long total) {}

    // 正文只匹配一次。窗口内只保留主键、序号和总数，按目标页回表取摘要和命中片段。
    @Select("""
            <script>
            SELECT ${ew.sqlSelect}, hits.total,
                SUBSTRING(body, GREATEST(1, COALESCE(
                    <foreach collection="words" item="word" separator=",">
                        NULLIF(LOCATE(#{word}, LOWER(body)), 0)
                    </foreach>, NULL) - 56), 212) AS snippet
            FROM article JOIN (
                SELECT row_id AS hit_id, COUNT(*) OVER () AS total,
                    ROW_NUMBER() OVER (ORDER BY
                        <foreach collection="words" item="word" separator=" + ">
                            CASE WHEN LOCATE(#{word}, LOWER(title)) > 0 THEN 5
                                 WHEN LOCATE(#{word}, LOWER(tags)) > 0 THEN 3
                                 WHEN LOCATE(#{word}, LOWER(summary)) > 0 THEN 1
                                 ELSE 0 END
                        </foreach> DESC, post_date DESC, changed_at DESC, id DESC) AS pos
                FROM article ${ew.customSqlSegment}
            ) hits ON hits.hit_id = article.row_id
            WHERE FLOOR((hits.pos - 1) / #{size}) = LEAST(#{page} - 1, FLOOR((hits.total - 1) / #{size}))
            ORDER BY hits.pos
            </script>
            """)
    @ConstructorArgs({
            @Arg(id = true, column = "row_id", javaType = Article.class, resultMap = "mybatis-plus_Article"),
            @Arg(column = "total", javaType = long.class)
    })
    List<SearchHit> search(@Param("ew") QueryWrapper<Article> rows, @Param("words") List<String> words,
                           @Param("size") int size, @Param("page") int page);

    default List<Article> recent(boolean featuredFirst) {
        return selectList(summaries(visible()).orderByDesc(featuredFirst, "featured")
                .orderByDesc(CHRONOLOGY).last(featuredFirst ? "LIMIT 4" : "LIMIT 3"));
    }

    // 置顶、精选也会更新 changed_at。订阅按首个发布版本排序，站点地图只看最后一次发布。
    @Select("SELECT id, title, summary, post_date,"
            + " (SELECT r.published_at FROM article_revision r WHERE r.article_row = article.row_id"
            + " ORDER BY r.id LIMIT 1) AS published_at FROM article WHERE " + ArticleVisibility.VISIBLE
            + " ORDER BY post_date DESC, published_at DESC, id DESC LIMIT 20")
    List<FeedItem> subscriptions();

    @Select("SELECT id, YEAR(post_date) AS yr,"
            + " (SELECT r.published_at FROM article_revision r WHERE r.article_row = article.row_id"
            + " ORDER BY r.id DESC LIMIT 1) AS modified_at FROM article WHERE " + ArticleVisibility.VISIBLE
            + " ORDER BY post_date DESC, id DESC")
    List<Sitemap.Page> sitemap();

    @Select("SELECT YEAR(post_date) AS yr, COUNT(*) AS total FROM article WHERE " + ArticleVisibility.VISIBLE
            + " GROUP BY YEAR(post_date) ORDER BY yr DESC")
    List<ArticleArchive.YearCount> years();

    @Select("SELECT id, title, post_date FROM article WHERE " + ArticleVisibility.VISIBLE
            + " AND post_date >= #{start} AND post_date < #{end} ORDER BY post_date DESC, changed_at DESC, id DESC")
    List<ArticleLink> archive(LocalDate start, LocalDate end);

    record ProjectCount(String project, long total) {}

    @Select("SELECT project, COUNT(*) AS total FROM article WHERE " + ArticleVisibility.VISIBLE
            + " AND project IS NOT NULL GROUP BY project")
    List<ProjectCount> projectCounts();

    @Select("SELECT id, title, post_date FROM article WHERE project = #{project} AND " + ArticleVisibility.PUBLISHED
            + " AND id = (SELECT lead_article_id FROM project WHERE id = #{project} AND NOT hidden)")
    ArticleLink projectLead(String project);

    default ArticleLink neighbor(Article article, boolean next) {
        // 展开三列比较，让 MySQL 从索引中的相邻位置开始读。
        var row = selectOne(visible().select("id", "title", "post_date")
                .eq(article.project != null, "project", article.project)
                .isNull(article.project == null, "project")
                .apply("""
                        (post_date %1$s {0}
                         OR (post_date = {0} AND changed_at %1$s {1})
                         OR (post_date = {0} AND changed_at = {1} AND id %1$s {2}))
                        """.formatted(next ? ">" : "<"), article.date, article.changedAt, article.id)
                .orderBy(true, next, CHRONOLOGY).last("LIMIT 1"));
        return row == null ? null : new ArticleLink(row.id, row.title, row.date);
    }

    default Article published(String id) {
        return selectOne(visible().eq("id", id));
    }

    default List<Article> versions(String id, boolean forUpdate) {
        // 写入时也要锁定回收站里的行，防止旧编辑窗口把同一编号当成新稿。
        return selectList(Wrappers.<Article>query().eq("id", id)
                .isNull(!forUpdate, "purge_at").last(forUpdate, "FOR UPDATE"));
    }

    @Select("""
            SELECT id FROM article WHERE scheduled_at <= #{now} AND draft AND purge_at IS NULL
            ORDER BY scheduled_at, row_id LIMIT 50
            """)
    List<String> due(long now);

    @Update("UPDATE article SET scheduled_at = #{time}, changed_at = #{version} WHERE row_id = #{rowId}")
    void setSchedule(long rowId, Long time, long version);

    @Update("""
            UPDATE article SET scheduled_at = NULL, changed_at = GREATEST(changed_at + 1, #{now})
            WHERE project = #{project} AND scheduled_at IS NOT NULL
            """)
    void cancelProjectSchedules(String project, long now);

    @Update("""
            UPDATE article SET purge_at = #{purgeAt}, scheduled_at = NULL, withdrawn = NOT draft, changed_at = #{version}
            WHERE id = #{id}
            """)
    void setTrashDeadline(String id, Long purgeAt, long version);

    @Delete("DELETE FROM article WHERE id = #{id} AND purge_at IS NOT NULL")
    void purge(String id);

    @Delete("DELETE FROM article WHERE purge_at <= #{now}")
    void purgeExpired(long now);

    default void detachProject(String id, boolean hidden) {
        update(Wrappers.<Article>update().eq("project", id).set("project", null).set("scheduled_at", null)
                .setSql(hidden, "withdrawn = NOT draft")
                .setSql("changed_at = GREATEST(changed_at + 1, {0})", System.currentTimeMillis()));
    }
}
