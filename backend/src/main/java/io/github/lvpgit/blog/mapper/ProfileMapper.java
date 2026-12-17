package io.github.lvpgit.blog.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import io.github.lvpgit.blog.entity.Profile;
import org.apache.ibatis.annotations.*;

@Mapper
public interface ProfileMapper extends BaseMapper<Profile> {
    @Select("""
            SELECT type, period, title, organization, description, degree, department
            FROM profile_experience WHERE profile_id = 1 ORDER BY position
            """)
    List<Profile.Experience> experiences();

    @Delete("DELETE FROM profile_experience WHERE profile_id = 1")
    void clearExperiences();

    @Insert("""
            INSERT INTO profile_experience (profile_id, position, type, period, title, organization, description, degree, department)
            VALUES (1, #{position}, #{item.type}, #{item.period}, #{item.title}, #{item.organization},
                    #{item.description}, #{item.degree}, #{item.department})
            """)
    void addExperience(int position, Profile.Experience item);

    @Select("SELECT COUNT(*) FROM profile WHERE avatar = #{url} OR resume = #{url}")
    boolean referencesFile(String url);
}
