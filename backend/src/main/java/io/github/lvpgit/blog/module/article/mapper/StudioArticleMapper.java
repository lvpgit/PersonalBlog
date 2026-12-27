package io.github.lvpgit.blog.module.article.mapper;

import java.util.List;

import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import io.github.lvpgit.blog.common.sql.ArticleVisibility;
import io.github.lvpgit.blog.module.article.dto.LinkSource;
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

    // 全部列表优先展示草稿。按项目或专栏筛选时，草稿已移走的发布稿仍属于原来的集合。
    String VERSIONS = "FROM article a LEFT JOIN article b ON b.id = a.id AND b.draft != a.draft ";
    String MATCH = """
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
                <otherwise>
                    (a.draft OR b.id IS NULL
                    <if test="filter.status == 'all' and filter.project != ''">
                        OR COALESCE(a.project, '') != COALESCE(b.project, '')
                    </if>
                    <if test="filter.status == 'all' and filter.series != ''">
                        OR COALESCE(a.series_id, '') != COALESCE(b.series_id, '')
                    </if>)
                </otherwise>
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

    @Select("<script>SELECT COUNT(*) " + VERSIONS + MATCH + "</script>")
    long count(@Param("filter") Filter filter);

    // 按浏览量排序时一次汇总各文章的记录。其他排序只查当前页的浏览量。
    @Select("""
            <script>
            <bind name="byViews" value="filter.sort == 'views' and filter.status != 'scheduled'"/>
            SELECT a.id, a.draft, a.title, a.post_date, a.summary, a.tags, a.project, a.series_id,
                   a.series_position, a.changed_at, a.pinned, a.featured, a.withdrawn, a.purge_at, a.scheduled_at,
                   CASE WHEN NOT a.draft THEN
                   <choose>
                       <when test="byViews">page.sort_key</when>
                       <otherwise>
                           (SELECT COALESCE(SUM(hits), 0) FROM daily_stats WHERE path = CONCAT('/articles/', a.id))
                       </otherwise>
                   </choose>
                   END AS views
            FROM article a JOIN (
                <choose>
                    <when test="filter.status == 'all' and !filter.filtered() and filter.sort == 'changed'">
                        SELECT id AS entry_id, MAX(changed_at) AS sort_key FROM article WHERE purge_at IS NULL GROUP BY id
                    </when>
                    <otherwise>
                        SELECT a.id AS entry_id,
                        <choose>
                            <when test="filter.status == 'scheduled'">-a.scheduled_at</when>
                            <when test="byViews">
                                CASE WHEN NOT a.draft OR b.id IS NOT NULL THEN COALESCE(totals.views, 0) END
                            </when>
                            <when test="filter.sort == 'published'">
                                CASE WHEN a.draft THEN b.post_date ELSE a.post_date END
                            </when>
                            <otherwise>
                                <if test="filter.sort == 'old'">-</if>
                                GREATEST(a.changed_at, COALESCE(b.changed_at, a.changed_at))
                            </otherwise>
                        </choose> AS sort_key
            """ + VERSIONS + """
                        <if test="byViews">
                            LEFT JOIN (
                                SELECT path, SUM(hits) AS views FROM daily_stats
                                WHERE path LIKE '/articles/%' GROUP BY path
                            ) totals ON totals.path = CONCAT('/articles/', a.id)
                        </if>
            """ + MATCH + """
                    </otherwise>
                </choose>
                ORDER BY sort_key DESC, entry_id DESC LIMIT #{size} OFFSET #{offset}
            ) page ON page.entry_id = a.id
            ORDER BY page.sort_key DESC, a.id DESC
            </script>
            """)
    @Results(id = "summary", value = {
            @Result(property = "date", column = "post_date"),
            @Result(property = "tags", column = "tags", typeHandler = Jackson3TypeHandler.class)
    })
    List<Article> summaries(Filter filter, int size, long offset);

    record LinkTarget(String id, String state) {}

    String IDS = "<foreach collection='ids' item='id' open='(' separator=',' close=')'>#{id}</foreach>";

    // 首次只读当前公开目录，按需分批取有变更的发布稿。两个查询使用同一可见性条件。
    @Select("""
            <script>
            SELECT id, title, project, series_id, changed_at,
                   <choose><when test="ids != null">body</when><otherwise>NULL AS body</otherwise></choose>
            FROM article WHERE
            """ + ArticleVisibility.VISIBLE + """
            <if test="ids != null">AND id IN
            """ + IDS + """
            </if>
            ORDER BY id
            </script>
            """)
    List<LinkSource> linkSources(@Param("ids") List<String> ids);

    // 已有发布稿时按它的可见性判断，未发布的修改不影响读者正在访问的链接。
    @Select("""
            <script>
            SELECT a.id, CASE WHEN a.purge_at IS NOT NULL THEN 'trash'
                WHEN a.draft THEN 'draft' WHEN a.withdrawn THEN 'withdrawn'
                WHEN p.hidden THEN 'hidden' ELSE 'public' END AS state
            """ + VERSIONS + """
            LEFT JOIN project p ON p.id = a.project
            WHERE (NOT a.draft OR b.id IS NULL) AND a.id IN
            """ + IDS + "</script>")
    List<LinkTarget> articleLinks(@Param("ids") List<String> ids);

    @Select("<script>SELECT id, CASE WHEN hidden THEN 'hidden' ELSE 'public' END AS state "
            + "FROM project WHERE id IN " + IDS + "</script>")
    List<LinkTarget> projectLinks(@Param("ids") List<String> ids);

    @Select("<script>SELECT s.id, CASE WHEN EXISTS (SELECT 1 FROM article WHERE series_id = s.id AND "
            + ArticleVisibility.VISIBLE + ") THEN 'public' ELSE 'empty' END AS state "
            + "FROM article_series s WHERE s.id IN " + IDS + "</script>")
    List<LinkTarget> seriesLinks(@Param("ids") List<String> ids);

    // MySQL 默认排序规则不区分大小写，标签筛选则要求完全一致。
    @Select("SELECT tags FROM article WHERE (purge_at IS NOT NULL) = #{trash} GROUP BY tags, CAST(tags AS BINARY)")
    @ResultMap("summary")
    List<Article> tagGroups(boolean trash);
}
