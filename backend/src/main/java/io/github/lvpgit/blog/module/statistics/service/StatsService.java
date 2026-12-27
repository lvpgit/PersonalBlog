package io.github.lvpgit.blog.module.statistics.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.statistics.dto.StatsOverview;
import io.github.lvpgit.blog.module.statistics.dto.StatsOverview.Day;
import io.github.lvpgit.blog.module.statistics.mapper.StatsMapper;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.INVALID;

@Service
public class StatsService {
    static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private final StatsMapper stats;
    private final DailyVisitors visitors;
    private final boolean enabled;

    public StatsService(StatsMapper stats, DailyVisitors visitors, @Value("${blog.stats-enabled}") boolean enabled) {
        this.stats = stats;
        this.visitors = visitors;
        this.enabled = enabled;
    }

    public boolean enabled() {
        return enabled;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "0 0 0 * * *", zone = "Asia/Shanghai")
    public void startDay() {
        if (enabled) stats.startDay(LocalDate.now(ZONE));
    }

    // 只向有效访问确认去重日期，后续浏览无需再发送编号。
    public LocalDate view(String path, String visitor) {
        if (!enabled) return null;
        var today = LocalDate.now(ZONE);
        // 详情不存在或不公开时，INSERT SELECT 影响零行，也不能登记新访客。
        if (recordView(today, path) == 0 || visitor == null) return null;
        if (visitors.firstVisit(today, visitor)) stats.increment(today, "visitors");
        return today;
    }

    private int recordView(LocalDate date, String path) {
        if (path.startsWith("/articles/")) return stats.article(date, path.substring("/articles/".length()));
        if (path.startsWith("/projects/")) return stats.project(date, path.substring("/projects/".length()));
        if (path.startsWith("/series/")) return stats.series(date, path.substring("/series/".length()));
        return stats.increment(date, path);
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
        var previous = start.minusDays(days);
        var daily = stats.daily(previous, today);
        return new StatsOverview(stats.totalViews(), range(daily, start, days), range(daily, previous, days),
                stats.articles(previous, start, today), stats.projects(previous, start, today));
    }

    private List<Day> range(Map<LocalDate, Day> daily, LocalDate first, int days) {
        return first.datesUntil(first.plusDays(days))
                .map(date -> daily.getOrDefault(date, new Day(date, 0, 0, 0, null, 0, 0)))
                .toList();
    }
}
