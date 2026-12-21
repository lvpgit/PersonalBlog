package io.github.lvpgit.blog.module.article.mapper;

import java.util.List;

import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.common.sql.ArticleVisibility;
import io.github.lvpgit.blog.module.article.dto.SeriesDetail;
import io.github.lvpgit.blog.module.article.entity.Series;
import org.apache.ibatis.annotations.*;

@Mapper
public interface SeriesMapper {
    @Select("SELECT * FROM article_series ORDER BY name, id")
    List<Series> list();

    @Select("SELECT * FROM article_series WHERE id = #{id}")
    Series find(String id);

    @Select("SELECT id FROM article_series WHERE id = #{id} FOR UPDATE")
    String lock(String id);

    @Insert("INSERT INTO article_series (id, name, summary) VALUES (#{id}, #{name}, #{summary})")
    void insert(Series series);

    @Update("""
            UPDATE article_series SET name = #{name}, summary = #{summary}, revision = revision + 1
            WHERE id = #{id} AND revision = #{revision}
            """)
    int update(Series series);

    @Delete("DELETE FROM article_series WHERE id = #{id} AND revision = #{revision}")
    int delete(String id, long revision);

    @Select("""
            SELECT s.id, s.name, s.summary, COUNT(*) AS total, MAX(post_date) AS latest
            FROM article_series s JOIN article ON article.series_id = s.id WHERE
            """ + ArticleVisibility.VISIBLE + " GROUP BY s.id, s.name, s.summary ORDER BY latest DESC, s.name, s.id")
    List<SeriesDetail.Summary> published();

    @Select("SELECT id, title, post_date, summary FROM article WHERE series_id = #{id} AND "
            + ArticleVisibility.VISIBLE + " ORDER BY series_position, id")
    List<SeriesDetail.Chapter> chapters(String id);

    // 预览已撤回或暂时隐藏的文章时，只把当前篇目放回原位。
    @Select("SELECT id, title, post_date FROM article WHERE series_id = #{id} AND (("
            + ArticleVisibility.VISIBLE + ") OR (NOT draft AND id = #{article})) ORDER BY series_position, id")
    List<ArticleLink> links(String id, String article);

    @Select("SELECT COALESCE(MAX(series_position), 0) + 1 FROM article WHERE series_id = #{id} AND NOT draft")
    int nextPosition(String id);

    @Select("SELECT id FROM article WHERE series_id = #{id} AND NOT draft ORDER BY series_position, id FOR UPDATE")
    List<String> lockChapters(String id);

    @Update("UPDATE article SET series_position = #{position} WHERE id = #{article} AND NOT draft")
    void move(String article, int position);

    // 目录调整不触碰正文。只有归属改变时才让旧的编辑窗口失效。
    @Update("""
            UPDATE article SET series_id = #{target}, series_position = #{position},
                changed_at = GREATEST(changed_at + 1, #{now})
            WHERE id = #{article} AND draft = #{draft}
              AND (series_id = #{source} OR (series_id IS NULL AND #{source} IS NULL))
            """)
    int assign(String article, boolean draft, String source, String target, int position, long now);

    @Update("""
            UPDATE article SET series_id = NULL, series_position = 0, changed_at = GREATEST(changed_at + 1, #{now})
            WHERE series_id = #{id}
            """)
    void detach(String id, long now);
}
