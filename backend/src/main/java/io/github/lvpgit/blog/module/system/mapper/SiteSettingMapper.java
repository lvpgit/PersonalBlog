package io.github.lvpgit.blog.module.system.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.github.lvpgit.blog.module.system.entity.SiteSetting;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface SiteSettingMapper extends BaseMapper<SiteSetting> {
    default boolean advanceRevision(long revision) {
        return update(Wrappers.<SiteSetting>update().eq("id", 1).eq("revision", revision)
                .set("revision", revision + 1)) == 1;
    }
}
