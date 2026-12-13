package io.github.lvpgit.blog.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.github.lvpgit.blog.entity.Portfolio;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface PortfolioMapper extends BaseMapper<Portfolio> {
    default boolean advanceRevision(long revision) {
        return update(Wrappers.<Portfolio>update().eq("id", 1).eq("revision", revision)
                .set("revision", revision + 1)) == 1;
    }
}
