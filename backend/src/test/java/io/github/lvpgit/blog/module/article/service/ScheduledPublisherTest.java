package io.github.lvpgit.blog.module.article.service;

import java.time.Duration;
import java.util.List;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.StudioPage.Filter;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.mapper.ArticleMapper;
import io.github.lvpgit.blog.module.media.mapper.ImageMapper;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import io.github.lvpgit.blog.module.system.service.PortfolioService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.*;
import static io.github.lvpgit.blog.module.article.service.ArticleService.Action.*;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ScheduledPublisherTest {
    private static final String ID = "schedule-example";
    private static final String IMAGE = "/api/media/schedule.png";
    private static final Filter SCHEDULED = new Filter("scheduled", "", "", "", "");
    private final long tomorrow = System.currentTimeMillis() + Duration.ofDays(1).toMillis();

    @Autowired ArticleService articles;
    @Autowired ArticleMapper mapper;
    @Autowired ScheduledPublisher publisher;
    @Autowired ProjectService projects;
    @Autowired PortfolioService portfolio;
    @Autowired SeriesService series;
    @Autowired ImageMapper images;

    private Article post(String title) {
        var post = new Article();
        post.id = ID;
        post.title = title;
        post.body = "正文 ![图](" + IMAGE + ")";
        post.tags = List.of("预约");
        return post;
    }

    @Test
    void onlyDueDraftPublishesOnceWithItsHistoryAndImages() {
        var scheduled = articles.schedule(post("待发布"), null, tomorrow);
        var later = post("更晚的稿件");
        later.id = "later";
        articles.schedule(later, null, tomorrow + 1000);
        var page = articles.list(1, SCHEDULED);
        assertThat(page.counts().scheduled()).isEqualTo(2);
        assertThat(page.items()).extracting(e -> e.draft().id).containsExactly(ID, later.id);
        assertThat(page.items().getFirst().draft().body).isNull();
        assertThat(page.items().getFirst().draft().scheduledAt).isEqualTo(tomorrow);
        assertThat(articles.list(1, new Filter("scheduled", "_none", "", "预约", "待发布")).total()).isOne();
        assertThat(mapper.due(tomorrow - 1)).isEmpty();
        assertThat(mapper.due(tomorrow)).containsExactly(ID);
        publisher.publishDue();
        assertThat(articles.history(ID)).isEmpty();
        assertThat(articles.published("待发布")).isEmpty();
        assertThat(articles.sitemap().articles()).noneMatch(p -> p.id().equals(ID));
        assertThat(articles.subscriptions()).noneMatch(p -> p.id().equals(ID));
        assertThat(images.isPublic(IMAGE)).isFalse();

        mapper.setSchedule(scheduled.draft().rowId, 1L, scheduled.changedAt());
        publisher.publishDue();
        publisher.publishDue();
        var live = articles.edit(ID);
        assertThat(live.draft()).isNull();
        assertThat(live.published().scheduledAt).isNull();
        assertThat(articles.history(ID)).hasSize(1);
        assertThat(articles.detail(ID).article().title).isEqualTo("待发布");
        assertThat(articles.subscriptions()).anyMatch(p -> p.id().equals(ID));
        assertThat(images.isPublic(IMAGE)).isTrue();
        assertThat(articles.list(1, SCHEDULED).total()).isOne();
    }

    @Test
    void editingOrRestoringCancelsButNoOpSavesAndReschedulingKeepTheDraft() {
        var first = articles.schedule(post("原文"), null, tomorrow);
        var same = articles.save(post("原文"), false, first.changedAt(), null, true);
        assertThat(same.changedAt()).isEqualTo(first.changedAt());
        assertThat(same.draft().scheduledAt).isEqualTo(tomorrow);
        var moved = articles.schedule(post("原文"), same.changedAt(), tomorrow + 60_000);
        assertThat(moved.changedAt()).isGreaterThan(first.changedAt());
        assertThat(moved.draft().scheduledAt).isEqualTo(tomorrow + 60_000);
        assertThat(articles.history(ID, true)).isEmpty();
        assertThatThrownBy(() -> articles.manage(ID, CANCEL_SCHEDULE, first.changedAt()))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
        var edited = articles.save(post("还没写完"), false, moved.changedAt(), null, true);
        assertThat(edited.draft().scheduledAt).isNull();
        assertThat(articles.list(1, SCHEDULED).items()).isEmpty();
        var again = articles.schedule(post("修订"), edited.changedAt(), tomorrow);
        var restored = articles.restore(ID, articles.history(ID, true).getLast().id(), again.changedAt(), true);
        assertThat(restored.draft().title).isEqualTo("原文");
        assertThat(restored.draft().scheduledAt).isNull();
    }

    @Test
    void replacementKeepsTheLiveArticleUntilDueAndPreservesItsPosition() {
        var column = series.save(null, "预约专栏", "", 0);
        var first = post("原发布稿");
        first.seriesId = column.id();
        var live = articles.save(first, true, null, null);
        var draft = post("新版定时稿");
        draft.seriesId = column.id();
        var scheduled = articles.schedule(draft, live.changedAt(), tomorrow);
        articles.manage(ID, PIN, scheduled.changedAt());
        assertThat(articles.detail(ID).article().title).isEqualTo("原发布稿");
        assertThat(articles.history(ID)).hasSize(1);
        assertThat(articles.list(1, new Filter("scheduled", "", column.id(), "", "原发布稿")).total()).isOne();
        mapper.setSchedule(scheduled.draft().rowId, 1L, scheduled.changedAt());
        publisher.publishDue();
        var updated = articles.edit(ID);
        assertThat(updated.published().title).isEqualTo("新版定时稿");
        assertThat(updated.published().date).isEqualTo(live.published().date);
        assertThat(updated.published().pinned).isTrue();
        assertThat(updated.seriesPosition()).isEqualTo(live.seriesPosition());
        assertThat(articles.history(ID)).hasSize(2);
        assertThatThrownBy(() -> articles.schedule(post("过期窗口"), scheduled.changedAt(), tomorrow))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
    }

    @Test
    void cancellingWithdrawingAndRestoringFromTrashNeverRepublishes() {
        var original = post("原文");
        original.project = "needle";
        var live = articles.save(original, true, null, false);
        var project = projects.detail("needle").project();
        project.leadArticleId = ID;
        portfolio.saveProject(project, false, portfolio.view().revision(), null);
        var first = articles.schedule(post("预约"), live.changedAt(), tomorrow);
        articles.manage(ID, CANCEL_SCHEDULE, first.changedAt());
        assertThat(projects.detail("needle").project().leadArticleId).isEqualTo(ID);
        var cancelled = articles.edit(ID);
        assertThat(cancelled.draft().title).isEqualTo("预约");
        assertThat(cancelled.draft().scheduledAt).isNull();
        var second = articles.schedule(post("预约"), cancelled.changedAt(), tomorrow);
        articles.manage(ID, WITHDRAW, second.changedAt());
        assertThat(projects.detail("needle").project().leadArticleId).isEmpty();
        var withdrawn = articles.edit(ID);
        assertThat(withdrawn.draft().scheduledAt).isNull();
        assertThat(withdrawn.published().withdrawn).isTrue();
        var third = articles.schedule(post("预约"), withdrawn.changedAt(), tomorrow);
        articles.manage(ID, DELETE, third.changedAt());
        var trash = articles.list(1, new Filter("trash", "", "", "", ID)).items().getFirst();
        assertThat(trash.draft().scheduledAt).isNull();
        articles.manage(ID, RESTORE, trash.changedAt());
        assertThat(articles.edit(ID).draft().scheduledAt).isNull();
        assertThat(articles.edit(ID).published().withdrawn).isTrue();
    }

    @Test
    void changingOwnershipOrHidingTheProjectCancelsPendingPublication() {
        var column = series.save(null, "待发布专栏", "", 0);
        var draft = post("归属变更");
        draft.seriesId = column.id();
        draft.project = "needle";
        articles.schedule(draft, null, tomorrow);
        series.delete(column.id(), column.revision());
        var detached = articles.edit(ID);
        assertThat(detached.draft().scheduledAt).isNull();
        articles.schedule(detached.draft(), detached.changedAt(), tomorrow);
        var project = projects.list(true).stream().filter(p -> p.id.equals("needle")).findFirst().orElseThrow();
        project.hidden = true;
        portfolio.saveProject(project, false, portfolio.view().revision(), null);
        var hidden = articles.edit(ID);
        assertThat(hidden.draft().scheduledAt).isNull();
        assertThatThrownBy(() -> articles.schedule(hidden.draft(), hidden.changedAt(), tomorrow))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
    }

    @Test
    void rejectsPastTimesAndIncompleteDrafts() {
        assertThatThrownBy(() -> articles.schedule(post("过去"), null, 1))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(INVALID));
        var empty = post("空正文");
        empty.body = "   ";
        assertThatThrownBy(() -> articles.schedule(empty, null, tomorrow)).isInstanceOf(ContentException.class);
        assertThat(articles.list(1, SCHEDULED).total()).isZero();
    }
}
