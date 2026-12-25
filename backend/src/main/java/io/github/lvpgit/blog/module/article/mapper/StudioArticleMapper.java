package io.github.lvpgit.blog.module.article.mapper;

import java.util.List;

import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import io.github.lvpgit.blog.module.article.dto.StudioPage.Counts;
import io.github.lvpgit.blog.module.article.dto.StudioPage.Filter;
import io.github.lvpgit.blog.module.article.entity.Article;
import org.apache.ibatis.annotations.*;

@Mapper
public interface StudioArticleMapper {
    @Select("""
            SELECT COUNT(DISTINCT CASE WHEN NOT trashed THEN id END),
                COUNT(CASE WHEN NOT trashed AND draft THEN 1 END),
                COUNT(CASE WHEN NOT trashed AND NOT draft AND NOT withdrawn THEN 1 END),
                COUNT(CASE WHEN NOT trashed AND NOT draft AND withdrawn THEN 1 END),
                COUNT(CASE WHEN visible THEN 1 END),
                COUNT(CASE WHEN visible AND featured THEN 1 END),
                COUNT(CASE WHEN visible AND pinned THEN 1 END),
                COUNT(DISTINCT CASE WHEN trashed THEN id END),
                COUNT(CASE WHEN NOT trashed AND draft THEN scheduled_at END)
            FROM (
                SELECT a.id, a.draft, a.withdrawn, a.featured, a.pinned, a.scheduled_at,
                    a.purge_at IS NOT NULL AS trashed,
                    (a.purge_at IS NULL AND NOT a.draft AND NOT a.withdrawn AND NOT COALESCE(p.hidden, FALSE)) AS visible
                FROM article a LEFT JOIN project p ON p.id = a.project
            ) versions
            """)
    Counts counts();

    // 全部优先展示草稿，发布和撤回只按发布稿筛选。
    String MATCH = """
            FROM article a LEFT JOIN article b ON b.id = a.id AND b.draft != a.draft
            <if test="filter.q != ''">
                LEFT JOIN project p ON p.id = a.project
                LEFT JOIN article_series s ON s.id = a.series_id
            </if>
            WHERE a.purge_at IS <if test="filter.status == 'trash'">NOT</if> NULL AND
            <choose>
                <when test="filter.status == 'draft'">a.draft</when>
                <when test="filter.status == 'scheduled'">a.draft AND a.scheduled_at IS NOT NULL</when>
                <when test="filter.status == 'published'">NOT a.draft AND NOT a.withdrawn</when>
                <when test="filter.status == 'withdrawn'">NOT a.draft AND a.withdrawn</when>
                <otherwise>(a.draft OR b.id IS NULL)</otherwise>
            </choose>
            <choose>
                <when test="filter.project == '_none'">AND a.project IS NULL</when>
                <when test="filter.project != ''">AND a.project = #{filter.project}</when>
            </choose>
            <choose>
                <when test="filter.series == '_none'">AND a.series_id IS NULL</when>
                <when test="filter.series != ''">AND a.series_id = #{filter.series}</when>
            </choose>
            <if test="filter.tag != ''">AND JSON_CONTAINS(a.tags, JSON_ARRAY(#{filter.tag}))</if>
            <if test="filter.q != ''">
                AND (a.id = #{filter.q} OR LOCATE(LOWER(#{filter.q}), LOWER(CONCAT_WS(' ', a.title,
                    CASE WHEN a.draft THEN b.title END, p.name, s.name, a.tags))) > 0)
            </if>
            """;

    @Select("<script>SELECT COUNT(*) " + MATCH + "</script>")
    long count(@Param("filter") Filter filter);

    // 先分页再取两份摘要。定时稿按发布时间升序，其他列表按两份稿件的最近修改时间降序。
    @Select("""
            <script>
            SELECT a.id, a.draft, a.title, a.post_date, a.summary, a.tags, a.project, a.series_id,
                   a.series_position, a.changed_at, a.pinned, a.featured, a.withdrawn, a.purge_at, a.scheduled_at,
                   CASE WHEN NOT a.draft THEN (
                       SELECT COALESCE(SUM(hits), 0) FROM daily_stats WHERE path = CONCAT('/articles/', a.id)
                   ) END AS views
            FROM article a JOIN (
                <choose>
                    <when test="filter.status == 'all' and !filter.filtered()">
                        SELECT id AS entry_id, MAX(changed_at) AS latest FROM article WHERE purge_at IS NULL GROUP BY id
                    </when>
                    <otherwise>
                        SELECT a.id AS entry_id,
                        <choose>
                            <when test="filter.status == 'scheduled'">-a.scheduled_at</when>
                            <otherwise>GREATEST(a.changed_at, COALESCE(b.changed_at, a.changed_at))</otherwise>
                        </choose> AS latest
            """ + MATCH + """
                    </otherwise>
                </choose>
                ORDER BY latest DESC, entry_id DESC LIMIT #{size} OFFSET #{offset}
            ) page ON page.entry_id = a.id
            ORDER BY page.latest DESC, a.id DESC
            </script>
            """)
    @Results(id = "summary", value = {
            @Result(property = "date", column = "post_date"),
            @Result(property = "tags", column = "tags", typeHandler = Jackson3TypeHandler.class)
    })
    List<Article> summaries(Filter filter, int size, long offset);

    // MySQL 默认排序规则不区分大小写，标签筛选则要求完全一致。
    @Select("SELECT tags FROM article WHERE (purge_at IS NOT NULL) = #{trash} GROUP BY tags, CAST(tags AS BINARY)")
    @ResultMap("summary")
    List<Article> tagGroups(boolean trash);
}
