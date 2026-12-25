package io.github.lvpgit.blog.module.media.mapper;

import java.util.List;

import io.github.lvpgit.blog.common.sql.ArticleVisibility;
import io.github.lvpgit.blog.module.media.dto.LibraryImage;
import org.apache.ibatis.annotations.*;

@Mapper
public interface ImageMapper {
    record Upload(String url, String name) {}

    @Insert("INSERT INTO image_upload (url, original_name) VALUES (#{url}, #{name})")
    void remember(String url, String name);

    @Select("SELECT url, original_name AS name FROM image_upload")
    List<Upload> names();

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
