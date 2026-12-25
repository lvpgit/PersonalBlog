package io.github.lvpgit.blog.module.article.mapper;

import java.util.List;

import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import io.github.lvpgit.blog.module.article.dto.RevisionSummary;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.media.ImageLinks;
import org.apache.ibatis.annotations.*;

@Mapper
public interface ArticleRevisionMapper {
    default void record(Article post) {
        if (!post.draft) capture(post.rowId);
        clearCurrentImages(post.rowId);
        var links = ImageLinks.in(post.body);
        if (!links.isEmpty()) {
            addImages(post.rowId, 0, links);
            if (!post.draft) addImages(post.rowId, latestId(post.rowId), links);
        }
    }

    // 草稿行独立于发布行。覆盖前将旧正文和当前图片引用一并转到历史记录。
    default void archiveDraft(long rowId) {
        capture(rowId);
        moveImages(rowId, latestId(rowId));
        var cutoff = expiredId(rowId);
        if (cutoff != null) {
            deleteImages(rowId, cutoff);
            deleteVersions(rowId, cutoff);
        }
    }

    @Select("SELECT published_at FROM article_revision WHERE article_row = #{rowId} ORDER BY id DESC LIMIT 1")
    Long lastSavedAt(long rowId);

    @Update("UPDATE article_image SET revision_id = #{revisionId} WHERE article_row = #{rowId} AND revision_id = 0")
    void moveImages(long rowId, long revisionId);

    @Select("SELECT id FROM article_revision WHERE article_row = #{rowId} ORDER BY id DESC LIMIT 1 OFFSET 10")
    Long expiredId(long rowId);

    @Delete("DELETE FROM article_image WHERE article_row = #{rowId} AND revision_id BETWEEN 1 AND #{cutoff}")
    void deleteImages(long rowId, long cutoff);

    @Delete("DELETE FROM article_revision WHERE article_row = #{rowId} AND id <= #{cutoff}")
    void deleteVersions(long rowId, long cutoff);

    @Delete("DELETE FROM article_image WHERE article_row = #{rowId} AND revision_id = 0")
    void clearCurrentImages(long rowId);

    @Select("SELECT MAX(id) FROM article_revision WHERE article_row = #{rowId}")
    long latestId(long rowId);

    @Insert("""
            <script>
            INSERT INTO article_image (article_row, revision_id, url) VALUES
            <foreach collection="links" item="url" separator=",">(#{rowId}, #{revisionId}, #{url})</foreach>
            </script>
            """)
    void addImages(long rowId, long revisionId, List<String> links);

    @Insert("""
            INSERT INTO article_revision (article_row, published_at, title, summary, body, tags, project, project_name,
                                          series_id, series_name)
            SELECT a.row_id, a.changed_at, a.title, a.summary, a.body, a.tags, a.project, p.name,
                   a.series_id, s.name
            FROM article a LEFT JOIN project p ON p.id = a.project
            LEFT JOIN article_series s ON s.id = a.series_id WHERE a.row_id = #{rowId}
            """)
    void capture(long rowId);

    @Select("""
            SELECT r.id, CASE WHEN NOT a.draft THEN r.published_at END AS published_at,
                   CASE WHEN a.draft THEN r.published_at END AS saved_at,
                   r.title, r.project, r.project_name, r.series_id, r.series_name
            FROM article_revision r JOIN article a ON a.row_id = r.article_row
            WHERE a.id = #{articleId} AND a.purge_at IS NULL AND (#{includeDrafts} OR NOT a.draft)
            ORDER BY a.draft, r.id DESC
            """)
    List<RevisionSummary> list(String articleId, boolean includeDrafts);

    @Select("""
            SELECT a.id, a.post_date, r.title, r.summary, r.body, r.tags, r.project, r.series_id
            FROM article_revision r JOIN article a ON a.row_id = r.article_row
            WHERE a.id = #{articleId} AND a.purge_at IS NULL AND r.id = #{revisionId}
            """)
    @Results({
            @Result(property = "date", column = "post_date"),
            @Result(property = "tags", column = "tags", typeHandler = Jackson3TypeHandler.class)
    })
    Article find(String articleId, long revisionId);
}
