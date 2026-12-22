package io.github.lvpgit.blog.module.auth.mapper;

import java.util.List;

import io.github.lvpgit.blog.module.auth.entity.AccountActivity;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface AccountActivityMapper {
    String CUTOFF = "TIMESTAMPADD(DAY, -30, CURRENT_TIMESTAMP(3))";

    @Insert("""
            INSERT INTO account_activity (event_type, browser, os, affected_sessions)
            VALUES (#{type}, #{browser}, #{os}, #{affectedSessions})
            """)
    void insert(AccountActivity.Type type, String browser, String os, int affectedSessions);

    @Select("""
            SELECT id, occurred_at, event_type, browser, os, affected_sessions
            FROM account_activity
            WHERE id < #{before} AND occurred_at >=
            """ + CUTOFF + " ORDER BY id DESC LIMIT #{limit}")
    List<AccountActivity> recent(long before, int limit);

    @Delete("DELETE FROM account_activity WHERE occurred_at < " + CUTOFF)
    int deleteExpired();
}
