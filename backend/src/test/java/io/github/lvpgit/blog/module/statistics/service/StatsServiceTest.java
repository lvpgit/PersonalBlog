package io.github.lvpgit.blog.module.statistics.service;

import java.time.LocalDate;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.StudioPage;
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
    final DailyVisitors visitors = new TestDailyVisitors();
    StatsService stats;
    final LocalDate today = LocalDate.now(StatsService.ZONE);

    @BeforeEach
    void start() {
        stats = new StatsService(mapper, visitors, true);
    }

    @Test
    void localPreviewDoesNotWriteOrEraseEarlierData() {
        var off = new StatsService(mapper, visitors, false);
        stats.view("/", null);
        off.startDay();
        off.view("/about", "ignored");
        off.view("/projects/needle", null);
        off.download();
        assertThat(off.overview(7).total()).isOne();
        assertThat(off.overview(7).days().getLast()).isEqualTo(new Day(today, 1, 0, 0, null, 0, 0));
        assertThatThrownBy(() -> stats.overview(8)).isInstanceOf(ContentException.class);
    }

    @Test
    void visitorsAreUniqueAcrossPagesAndInstancesAndCollectedZerosDifferFromMissingDays() {
        var other = new StatsService(mapper, visitors, true);
        stats.startDay();
        mapper.startDay(today.minusDays(1));
        mapper.increment(today.minusDays(2), "/about");
        stats.view("/", "one");
        other.view("/articles", "one");
        stats.view("/about", "two");
        other.view("/projects/needle", "one");
        other.view("/archive", null);
        other.download();
        other.startDay();
        var report = stats.overview(7);
        assertThat(report.total()).isEqualTo(6);
        assertThat(report.days().getLast()).isEqualTo(new Day(today, 5, 1, 1, 2L, 0, 1));
        assertThat(report.days().get(5).visitors()).isZero();
        assertThat(report.days().get(4).visitors()).isNull();
    }

    @Test
    void rangesIncludeTodayFillGapsAndExcludeDownloadsFromViews() {
        mapper.increment(today.minusDays(30), "/");
        mapper.increment(today.minusDays(29), "/");
        mapper.increment(today.minusDays(7), "/about");
        mapper.increment(today.minusDays(6), "/archive");
        mapper.increment(today.minusDays(1), "/articles");
        stats.view("/about", null);
        stats.view("/about", null);
        stats.download();
        var week = stats.overview(7);
        assertThat(week.total()).isEqualTo(7);
        assertThat(week.days()).hasSize(7);
        assertThat(week.days().getFirst()).isEqualTo(new Day(today.minusDays(6), 1, 0, 0, null, 0, 0));
        assertThat(week.days().get(1)).isEqualTo(new Day(today.minusDays(5), 0, 0, 0, null, 0, 0));
        assertThat(week.days().getLast()).isEqualTo(new Day(today, 2, 2, 1, null, 0, 0));
        var month = stats.overview(30);
        assertThat(month.days()).hasSize(30);
        assertThat(month.days().getFirst().date()).isEqualTo(today.minusDays(29));
        assertThat(month.days().stream().mapToLong(Day::views).sum()).isEqualTo(6);
    }

    @Test
    void adjacentPeriodsCountOnlyDetailPagesAndRankCurrentTraffic() {
        var path = "/articles/build-a-search-engine";
        for (int days : new int[]{7, 30}) {
            var start = today.minusDays(days - 1);
            var previous = start.minusDays(days);
            mapper.increment(previous.minusDays(1), path);
            mapper.increment(previous, path);
            mapper.startDay(previous.plusDays(1));
            mapper.increment(start.minusDays(1), path);
            mapper.increment(start.minusDays(1), "/projects/rill");
            mapper.increment(start.minusDays(1), "/projects/needle");
            mapper.increment(start, path);
            mapper.increment(start, "/articles");
            mapper.increment(start, "/projects");
            mapper.increment(start, "/series/example");
        }
        stats.view("/projects/needle", null);
        var week = stats.overview(7);
        assertThat(week.days().getFirst().articleViews()).isOne();
        assertThat(week.days().getFirst().projectViews()).isZero();
        assertThat(week.days().getFirst().views()).isEqualTo(4);
        assertThat(week.previousDays()).hasSize(7);
        assertThat(week.previousDays().getFirst().date()).isEqualTo(today.minusDays(13));
        assertThat(week.previousDays().get(1).visitors()).isZero();
        assertThat(week.previousDays().get(2).visitors()).isNull();
        assertThat(week.previousDays().getLast().projectViews()).isEqualTo(2);
        assertThat(week.articles()).extracting(Rank::views, Rank::previousViews).containsExactly(tuple(1L, 2L));
        assertThat(week.projects()).extracting(Rank::id, Rank::views, Rank::previousViews)
                .containsExactly(tuple("needle", 1L, 1L));
        var month = stats.overview(30);
        assertThat(month.previousDays()).hasSize(30);
        assertThat(month.previousDays().getLast().date()).isEqualTo(today.minusDays(30));
        assertThat(month.articles()).extracting(Rank::views, Rank::previousViews).containsExactly(tuple(5L, 2L));
    }

    @Test
    void onlyPublishedContentIsCountedAndRankedWhileHistoricalTotalsStayIntact() {
        var article = new Article();
        article.id = "stats";
        article.title = "公开标题";
        article.body = "文章";
        article.project = "needle";
        var draft = articles.save(article, false, null, null);
        stats.startDay();
        stats.view("/articles/stats", "draft");
        stats.view("/projects/absent", "absent");
        stats.view("/series/missing", "empty");
        assertThat(stats.overview(7).days().getLast().visitors()).isZero();
        var post = articles.save(article, true, draft.changedAt(), null);
        stats.view("/articles/stats", "reader");
        stats.view("/articles/stats", "reader");
        stats.view("/projects/needle", null);
        article.title = "草稿标题";
        articles.save(article, false, post.changedAt(), null);
        assertThat(stats.overview(7).articles()).containsExactly(new Rank("stats", "公开标题", 2, 0));
        var project = projects.detail("needle").project();
        project.hidden = true;
        var hidden = portfolio.saveProject(project, false, portfolio.view().revision(), null);
        stats.view("/projects/needle", "hidden");
        stats.view("/articles/stats", "hidden");
        var during = stats.overview(7);
        assertThat(during.articles()).isEmpty();
        assertThat(during.projects()).isEmpty();
        assertThat(during.total()).isEqualTo(3);
        assertThat(during.days().getLast().articleViews()).isEqualTo(2);
        assertThat(during.days().getLast().projectViews()).isOne();
        assertThat(during.days().getLast().visitors()).isOne();
        var filter = new StudioPage.Filter("all", "", "", "", "stats");
        var entry = articles.list(1, filter).items().getFirst();
        assertThat(entry.published().views).isEqualTo(2);
        assertThat(entry.draft().views).isNull();
        project.hidden = false;
        portfolio.saveProject(project, false, hidden.revision(), null);
        assertThat(stats.overview(7).projects()).containsExactly(new Rank("needle", project.name, 1, 0));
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
            stats.view("/articles/" + post.id, null);
        }
        mapper.article(today.minusDays(7), "stats-6");
        var filter = new StudioPage.Filter("all", "", "", "", "stats-6");
        assertThat(articles.list(1, filter).items().getFirst().published().views).isEqualTo(2);
        assertThat(articles.detail("stats-6").article().views).isNull();
        assertThat(stats.overview(7).articles()).extracting(Rank::id)
                .containsExactly("stats-1", "stats-2", "stats-3", "stats-4", "stats-5");
        assertThat(stats.overview(30).articles().getFirst()).isEqualTo(new Rank("stats-6", "第 6 篇", 2, 0));
    }
}
