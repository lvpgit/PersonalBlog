package io.github.lvpgit.blog.module.auth.service;

import java.util.List;
import java.util.concurrent.TimeUnit;

import io.github.lvpgit.blog.module.auth.entity.AccountActivity;
import io.github.lvpgit.blog.module.auth.mapper.AccountActivityMapper;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class AccountActivityService {
    private static final int PAGE_SIZE = 20;
    private final AccountActivityMapper activities;

    public AccountActivityService(AccountActivityMapper activities) {
        this.activities = activities;
    }

    @EventListener
    public void record(AccountEvent event) {
        try {
            activities.insert(event.type(), event.browser(), event.os(), event.affectedSessions());
        } catch (DataAccessException error) {
            // 活动写入失败不应改变已经完成的账号操作的响应。
            LoggerFactory.getLogger(AccountActivityService.class).warn("写入账号活动失败 {}", event.type(), error);
        }
    }

    public record Page(List<AccountActivity> items, boolean hasMore) {}

    public Page recent(Long before) {
        var rows = activities.recent(before == null ? Long.MAX_VALUE : before, PAGE_SIZE + 1);
        return new Page(rows.subList(0, Math.min(rows.size(), PAGE_SIZE)), rows.size() > PAGE_SIZE);
    }

    @Scheduled(fixedDelay = 1, timeUnit = TimeUnit.HOURS)
    public void purge() {
        activities.deleteExpired();
    }
}
