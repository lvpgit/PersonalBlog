package io.github.lvpgit.blog.module.statistics.service;

import java.time.LocalDate;
import java.time.ZoneId;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.service.ArticleService;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import io.github.lvpgit.blog.module.statistics.dto.StatsOverview.Day;
import io.github.lvpgit.blog.module.statistics.dto.StatsOverview.Rank;
import io.github.lvpgit.blog.module.statistics.mapper.StatsMapper;
import io.github.lvpgit.blog.module.system.service.PortfolioService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class StatsServiceTest {
    @Autowired StatsMapper mapper;
    @Autowired ArticleService articles;
    @Autowired PortfolioService portfolio;
    @Autowired ProjectService projects;
    StatsService stats;
    final LocalDate today = LocalDate.now(ZoneId.of("Asia/Shanghai"));

    @BeforeEach
    void start() {
        stats = new StatsService(mapper, true);
    }

    @Test
    void localPreviewDoesNotWriteOrEraseEarlierData() {
        var off = new StatsService(mapper, false);
        stats.view("/");
        off.view("/about");
        off.view("/projects/needle");
        off.download();
        assertThat(off.overview(7).total()).isOne();
        assertThat(off.overview(7).days().getLast()).isEqualTo(new Day(today, 1, 0, 0));
        assertThatThrownBy(() -> stats.overview(8)).isInstanceOf(ContentException.class);
    }

    @Test
    void rangesIncludeTodayFillGapsAndExcludeDownloadsFromViews() {
        mapper.increment(today.minusDays(30), "/");
        mapper.increment(today.minusDays(29), "/");
        mapper.increment(today.minusDays(7), "/about");
        mapper.increment(today.minusDays(6), "/archive");
        mapper.increment(today.minusDays(1), "/articles");
        stats.view("/about");
        stats.view("/about");
        stats.download();
        var week = stats.overview(7);
        assertThat(week.total()).isEqualTo(7);
        assertThat(week.days()).hasSize(7);
        assertThat(week.days().getFirst()).isEqualTo(new Day(today.minusDays(6), 1, 0, 0));
        assertThat(week.days().get(1)).isEqualTo(new Day(today.minusDays(5), 0, 0, 0));
        assertThat(week.days().getLast()).isEqualTo(new Day(today, 2, 2, 1));
        var month = stats.overview(30);
        assertThat(month.days()).hasSize(30);
        assertThat(month.days().getFirst().date()).isEqualTo(today.minusDays(29));
        assertThat(month.days().stream().mapToLong(Day::views).sum()).isEqualTo(6);
    }

    @Test
    void onlyPublishedContentIsCountedAndRankedWhileHistoricalTotalsStayIntact() {
        var article = new Article();
        article.id = "stats";
        article.title = "公开标题";
        article.body = "文章";
        article.project = "needle";
        var draft = articles.save(article, false, null, null);
        stats.view("/articles/stats");
        stats.view("/projects/absent");
        var post = articles.save(article, true, draft.changedAt(), null);
        stats.view("/articles/stats");
        stats.view("/articles/stats");
        stats.view("/projects/needle");
        article.title = "草稿标题";
        articles.save(article, false, post.changedAt(), null);
        assertThat(stats.overview(7).articles()).containsExactly(new Rank("stats", "公开标题", 2));
        var project = projects.detail("needle").project();
        project.hidden = true;
        var hidden = portfolio.saveProject(project, false, portfolio.view().revision(), null);
        stats.view("/projects/needle");
        stats.view("/articles/stats");
        var during = stats.overview(7);
        assertThat(during.articles()).isEmpty();
        assertThat(during.projects()).isEmpty();
        assertThat(during.total()).isEqualTo(3);
        project.hidden = false;
        portfolio.saveProject(project, false, hidden.revision(), null);
        assertThat(stats.overview(7).projects()).containsExactly(new Rank("needle", project.name, 1));
        assertThat(stats.overview(7).articles()).hasSize(1);
    }

    @Test
    void rankingsRespectTheChosenDatesAndBreakTiesById() {
        for (int i = 1; i <= 6; i++) {
            var post = new Article();
            post.id = "stats-" + i;
            post.title = "第 " + i + " 篇";
            post.body = "正文";
            articles.save(post, true, null, null);
            stats.view("/articles/" + post.id);
        }
        mapper.article(today.minusDays(7), "stats-6");
        assertThat(stats.overview(7).articles()).extracting(Rank::id)
                .containsExactly("stats-1", "stats-2", "stats-3", "stats-4", "stats-5");
        assertThat(stats.overview(30).articles().getFirst()).isEqualTo(new Rank("stats-6", "第 6 篇", 2));
    }
}
