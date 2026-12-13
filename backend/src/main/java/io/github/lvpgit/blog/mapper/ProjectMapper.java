package io.github.lvpgit.blog.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.github.lvpgit.blog.entity.Project;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ProjectMapper extends BaseMapper<Project> {
    default List<Project> byPosition() {
        return selectList(Wrappers.<Project>query().orderByDesc("position"));
    }

    default boolean nameTaken(Project project) {
        return exists(Wrappers.<Project>query().eq("name", project.name).ne("id", project.id));
    }
}
