package io.github.lvpgit.blog.module.auth.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import io.github.lvpgit.blog.module.auth.entity.AdminUser;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface AdminUserMapper extends BaseMapper<AdminUser> {
    @Update("UPDATE admin_user SET last_login_at = CURRENT_TIMESTAMP(3) WHERE id = 1")
    void recordLogin();

    @Update("UPDATE admin_user SET password_hash = #{replacement} WHERE id = 1 AND password_hash = #{previous}")
    int replacePassword(String previous, String replacement);
}
