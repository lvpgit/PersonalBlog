package io.github.lvpgit.blog.module.statistics.service;

import java.time.LocalDate;
import java.time.ZoneId;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.statistics.dto.StatsOverview;
import io.github.lvpgit.blog.module.statistics.mapper.StatsMapper;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.INVALID;

@Service
public class StatsService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private final StatsMapper stats;
    private final boolean enabled;

    public StatsService(StatsMapper stats, @Value("${blog.stats-enabled}") boolean enabled) {
        this.stats = stats;
        this.enabled = enabled;
    }

    public boolean enabled() {
        return enabled;
    }

    public void view(String path) {
        if (!enabled) return;
        var today = LocalDate.now(ZONE);
        if (path.startsWith("/articles/")) stats.article(today, path.substring("/articles/".length()));
        else if (path.startsWith("/projects/")) stats.project(today, path.substring("/projects/".length()));
        else if (path.startsWith("/series/")) stats.series(today, path.substring("/series/".length()));
        else stats.increment(today, path);
    }

    public void download() {
        if (!enabled) return;
        // 计数失败时仍要交付已经通过公开权限检查的简历。
        try {
            stats.increment(LocalDate.now(ZONE), "resume");
        } catch (DataAccessException error) {
            LoggerFactory.getLogger(StatsService.class).warn("记录简历下载次数失败", error);
        }
    }

    @Transactional(readOnly = true)
    public StatsOverview overview(int days) {
        if (days != 7 && days != 30) throw new ContentException(INVALID, "请选择近 7 天或近 30 天。");
        var today = LocalDate.now(ZONE);
        var start = today.minusDays(days - 1);
        var daily = stats.daily(start, today);
        var trend = start.datesUntil(today.plusDays(1))
                .map(date -> daily.getOrDefault(date, new StatsOverview.Day(date, 0, 0, 0)))
                .toList();
        return new StatsOverview(stats.totalViews(), trend, stats.articles(start, today), stats.projects(start, today));
    }
}
