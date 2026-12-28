package io.github.lvpgit.blog.module.media.mapper;

import java.util.List;

import io.github.lvpgit.blog.common.sql.ArticleVisibility;
import io.github.lvpgit.blog.module.media.dto.LibraryImage;
import org.apache.ibatis.annotations.*;

@Mapper
public interface ImageMapper {
    record Upload(String url, String name, String sha256, long version, Long trashedAt, boolean purging) {}

    String COLUMNS = "url, original_name AS name, sha256, version, trashed_at, purging";

    @Select("SELECT id FROM image_storage_lock WHERE id = 1 FOR UPDATE")
    int lockUpload();

    @Insert("INSERT INTO image_upload (url, original_name, sha256) VALUES (#{url}, #{name}, #{sha256})")
    void remember(String url, String name, String sha256);

    @Update("UPDATE image_upload SET sha256 = #{sha256} WHERE url = #{url}")
    void index(String url, String sha256);

    @Select("SELECT " + COLUMNS + " FROM image_upload")
    List<Upload> uploads();

    @Select("SELECT " + COLUMNS + " FROM image_upload WHERE sha256 = #{sha256} AND NOT purging ORDER BY trashed_at IS NOT NULL, url FOR UPDATE")
    List<Upload> duplicates(String sha256);

    String BY_URL = "SELECT " + COLUMNS + """
             FROM image_upload WHERE url IN
            <foreach collection="urls" item="url" open="(" separator="," close=")">#{url}</foreach>
            """;

    @Select("<script>" + BY_URL + "</script>")
    List<Upload> find(List<String> urls);

    @Select("<script>" + BY_URL + " ORDER BY url FOR UPDATE</script>")
    List<Upload> lock(List<String> urls);

    @Update("UPDATE image_upload SET trashed_at = #{time}, version = version + 1 WHERE url = #{url}")
    void setTrash(String url, Long time);

    @Update("UPDATE image_upload SET purging = TRUE WHERE url = #{url}")
    void markPurging(String url);

    @Delete("DELETE FROM image_upload WHERE url = #{url} AND purging")
    void forget(String url);

    // 包括未发布、已撤回、历史和文章回收站中的全部引用。
    @Select("""
            SELECT EXISTS (SELECT 1 FROM profile WHERE avatar = #{url})
                OR EXISTS (SELECT 1 FROM site_setting WHERE logo = #{url})
                OR EXISTS (SELECT 1 FROM project WHERE cover = #{url} OR diagram = #{url})
                OR EXISTS (SELECT 1 FROM article_image WHERE url = #{url})
            """)
    boolean referenced(String url);

    // PDF 只随个人资料公开。正文图片仅检查当前发布稿，历史版本不授予访问权。
    @Select("""
            SELECT EXISTS (SELECT 1 FROM profile WHERE avatar = #{url} OR resume = #{url})
                OR (#{url} NOT LIKE '%.pdf' AND (
                    EXISTS (SELECT 1 FROM site_setting WHERE logo = #{url})
                    OR EXISTS (SELECT 1 FROM project WHERE NOT hidden AND (cover = #{url} OR diagram = #{url}))
                    OR EXISTS (SELECT 1 FROM article_image i JOIN article ON article.row_id = i.article_row
                        WHERE i.revision_id = 0 AND i.url = #{url} AND
            """ + ArticleVisibility.VISIBLE + ")))")
    boolean isPublic(String url);

    // 标志、头像、项目的可见性随设置变化。只索引正文地址，查看时再判断公开范围。
    @Select("""
            SELECT logo AS url, 'logo' AS kind, '' AS target, name AS title, TRUE AS visible, 0 AS revision_id, 0 AS version, FALSE AS trashed
            FROM site_setting WHERE logo <> ''
            UNION ALL
            SELECT avatar, 'avatar', '', name, TRUE, 0, 0, FALSE FROM profile WHERE avatar <> ''
            UNION ALL
            SELECT cover, 'cover', id, name, NOT hidden, 0, 0, FALSE FROM project WHERE cover <> ''
            UNION ALL
            SELECT diagram, 'diagram', id, name, NOT hidden, 0, 0, FALSE FROM project WHERE diagram <> ''
            UNION ALL
            SELECT i.url, CASE WHEN a.draft THEN 'draft' WHEN a.withdrawn THEN 'withdrawn' ELSE 'article' END,
                   a.id, a.title, a.purge_at IS NULL AND NOT a.draft AND NOT a.withdrawn AND NOT COALESCE(p.hidden, FALSE),
                   0, 0, a.purge_at IS NOT NULL
            FROM article_image i JOIN article a ON a.row_id = i.article_row
            LEFT JOIN project p ON p.id = a.project WHERE i.revision_id = 0
            UNION ALL
            SELECT i.url, CASE WHEN a.draft THEN 'draftHistory' ELSE 'history' END, a.id, r.title, FALSE, r.id,
                   (SELECT COUNT(*) FROM article_revision v WHERE v.article_row = i.article_row AND v.id <= r.id),
                   a.purge_at IS NOT NULL
            FROM article_image i JOIN article a ON a.row_id = i.article_row
            JOIN article_revision r ON r.id = i.revision_id
            """)
    List<LibraryImage.Usage> usages();
}
