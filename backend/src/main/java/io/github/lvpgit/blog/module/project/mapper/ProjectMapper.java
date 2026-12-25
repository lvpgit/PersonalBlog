package io.github.lvpgit.blog.module.project.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.common.sql.ArticleVisibility;
import io.github.lvpgit.blog.module.project.dto.ProjectDetail;
import io.github.lvpgit.blog.module.project.entity.Project;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface ProjectMapper extends BaseMapper<Project> {
    default List<Project> byPosition(boolean includeHidden) {
        var query = Wrappers.<Project>query().orderByDesc("position");
        if (!includeHidden) {
            var details = List.of("architecture", "diagram", "challenge", "outcome", "snippet", "metrics", "leadArticleId");
            query.eq("hidden", false).select(Project.class, field -> !details.contains(field.getProperty()));
        }
        return selectList(query);
    }

    @Select("SELECT id FROM project WHERE NOT hidden ORDER BY id")
    List<String> publicIds();

    @Select("SELECT hidden FROM project WHERE id = #{id} FOR UPDATE")
    Boolean lockVisibility(String id);

    record PublicationProject(String id, boolean hidden, String leadArticleId) {}

    // 草稿和发布稿可能属于不同项目。更新文章索引时 MySQL 也会校验项目外键，先按同一顺序锁住相关项目。
    @Select("""
            SELECT id, hidden, lead_article_id FROM project
            WHERE id = #{target} OR id IN (SELECT project FROM article WHERE id = #{article})
            ORDER BY id FOR UPDATE
            """)
    List<PublicationProject> lockPublication(String article, String target);

    @Update("UPDATE project SET lead_article_id = '' WHERE id = #{project} AND lead_article_id = #{article}")
    void clearLead(String project, String article);

    @Select("SELECT COUNT(*) FROM article WHERE project = #{project} AND " + ArticleVisibility.PUBLISHED)
    int publishedCount(String project);

    @Select("""
            SELECT project AS id, COUNT(DISTINCT id) AS total,
                COUNT(CASE WHEN NOT draft AND NOT withdrawn THEN 1 END) AS published
            FROM article WHERE project IS NOT NULL AND purge_at IS NULL GROUP BY project
            """)
    List<ProjectDetail.Counts> recordCounts();

    // 访客入口先校验项目可见性，作者可在公开前预览同一份发布记录。
    @Select("SELECT id, title, post_date FROM article WHERE " + ArticleVisibility.PUBLISHED
            + " AND project = #{project} ORDER BY post_date, changed_at, id")
    List<ArticleLink> projectRecords(String project);

    @Select("SELECT COUNT(*) FROM article WHERE project = #{project} AND id = #{id} AND " + ArticleVisibility.PUBLISHED)
    boolean hasRecord(String project, String id);

    default void setPosition(String id, int position) {
        update(Wrappers.<Project>update().eq("id", id).set("position", position));
    }

    default boolean nameTaken(Project project) {
        return exists(Wrappers.<Project>query().eq("name", project.name).ne("id", project.id));
    }
}
