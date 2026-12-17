package io.github.lvpgit.blog.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.github.lvpgit.blog.entity.Project;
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

    // 项目变更和文章发布都先锁项目，再锁文章。转移文章时按同一顺序锁住两个项目。
    @Select("""
            SELECT id, hidden, lead_article_id FROM project
            WHERE id = #{target} OR id = (SELECT project FROM article WHERE id = #{article} AND NOT draft)
            ORDER BY id FOR UPDATE
            """)
    List<PublicationProject> lockPublication(String article, String target);

    @Update("UPDATE project SET lead_article_id = '' WHERE id = #{project} AND lead_article_id = #{article}")
    void clearLead(String project, String article);

    @Select("SELECT COUNT(*) FROM project WHERE NOT hidden AND (cover = #{url} OR diagram = #{url})")
    boolean referencesImage(String url);

    default void setPosition(String id, int position) {
        update(Wrappers.<Project>update().eq("id", id).set("position", position));
    }

    default boolean nameTaken(Project project) {
        return exists(Wrappers.<Project>query().eq("name", project.name).ne("id", project.id));
    }
}
