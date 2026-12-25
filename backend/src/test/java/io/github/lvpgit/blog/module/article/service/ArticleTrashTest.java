package io.github.lvpgit.blog.module.article.service;

import java.time.Duration;
import java.util.List;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.ArticleEntry;
import io.github.lvpgit.blog.module.article.dto.StudioPage.Filter;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.mapper.ArticleMapper;
import io.github.lvpgit.blog.module.media.mapper.ImageMapper;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import io.github.lvpgit.blog.module.system.service.PortfolioService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.*;
import static io.github.lvpgit.blog.module.article.service.ArticleService.Action.*;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ArticleTrashTest {
    @Autowired ArticleService articles;
    @Autowired ArticleMapper mapper;
    @Autowired SeriesService series;
    @Autowired ProjectService projects;
    @Autowired PortfolioService portfolio;
    @Autowired ImageMapper images;
    @Autowired JdbcTemplate db;

    private static final String ID = "trash-example";
    private static final String IMAGE = "/api/media/trash.png";
    private static final Filter TRASH = new Filter("trash", "", "", "", "");

    private Article post(String title) {
        var post = new Article();
        post.id = ID;
        post.title = title;
        post.body = "回收测试 ![图](" + IMAGE + ")";
        post.tags = List.of("回收标签");
        return post;
    }

    private ArticleEntry trashed() {
        return articles.list(1, TRASH).items().getFirst();
    }

    @Test
    void bothCopiesLeaveEveryPublicListAndReturnPrivatelyWithTheirHistory() {
        var all = new Filter("all", "", "", "", "");
        var before = articles.list(1, all);
        var published = articles.save(post("原始标题"), true, null, null);
        var first = articles.save(post("早期修订"), false, published.changedAt(), null);
        var edited = articles.save(post("当前修订"), false, first.changedAt(), null);
        var history = articles.history(ID, true);
        assertThat(history).hasSize(2);
        assertThat(images.isPublic(IMAGE)).isTrue();
        articles.manage(ID, DELETE, edited.changedAt());

        var page = articles.list(1, all);
        assertThat(page.counts().all()).isEqualTo(before.total());
        assertThat(page.counts().trash()).isOne();
        assertThat(page.tags()).doesNotContain("回收标签");
        for (var status : List.of("all", "published", "draft", "withdrawn")) {
            assertThat(articles.list(1, new Filter(status, "", "", "回收标签", "")).total()).isZero();
        }
        var bin = articles.list(1, new Filter("trash", "", "", "回收标签", "原始标题"));
        assertThat(bin.tags()).containsExactly("回收标签");
        assertThat(bin.total()).isOne();
        var item = bin.items().getFirst();
        assertThat(item.draft().body).isNull();
        assertThat(item.published().purgeAt).isEqualTo(item.draft().purgeAt)
                .isEqualTo(item.changedAt() + Duration.ofDays(30).toMillis());
        assertThat(articles.published("回收测试")).isEmpty();
        assertThat(articles.page(1, "", "", "回收测试").total()).isZero();
        assertThat(articles.recent(false)).noneMatch(p -> p.id.equals(ID));
        assertThat(articles.subscriptions()).noneMatch(p -> p.id().equals(ID));
        assertThat(articles.sitemap().articles()).noneMatch(p -> p.id().equals(ID));
        assertThat(articles.archive(null).items()).noneMatch(p -> p.id().equals(ID));
        assertThat(images.isPublic(IMAGE)).isFalse();
        assertThat(articles.history(ID, true)).isEmpty();
        assertThatThrownBy(() -> articles.revision(ID, history.getFirst().id()))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(NOT_FOUND));

        articles.manage(ID, RESTORE, item.changedAt());
        var restored = articles.edit(ID);
        assertThat(restored.published().withdrawn).isTrue();
        assertThat(restored.published().title).isEqualTo("原始标题");
        assertThat(restored.draft().title).isEqualTo("当前修订");
        assertThat(articles.history(ID, true)).isEqualTo(history);
        assertThat(images.isPublic(IMAGE)).isFalse();
        assertThatThrownBy(() -> articles.detail(ID)).isInstanceOf(ContentException.class);
        articles.save(restored.draft(), true, restored.changedAt(), null);
        assertThat(articles.detail(ID).article().title).isEqualTo("当前修订");
        assertThat(images.isPublic(IMAGE)).isTrue();
    }

    @Test
    void staleWindowsCannotPublishPurgeOrRestoreAnotherGeneration() {
        var draft = articles.save(post("独立草稿"), false, null, null);
        for (var action : List.of(PURGE, RESTORE)) {
            assertThatThrownBy(() -> articles.manage(ID, action, draft.changedAt()))
                    .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
        }
        articles.manage(ID, DELETE, draft.changedAt());
        var first = trashed();
        assertThatThrownBy(() -> articles.save(post("旧窗口"), true, draft.changedAt(), null))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
        assertThatThrownBy(() -> articles.manage(ID, DELETE, first.changedAt())).isInstanceOf(ContentException.class);
        articles.manage(ID, RESTORE, first.changedAt());
        var restored = articles.edit(ID);
        assertThat(restored.draft().purgeAt).isNull();
        assertThat(restored.published()).isNull();
        articles.manage(ID, DELETE, restored.changedAt());
        assertThatThrownBy(() -> articles.manage(ID, PURGE, first.changedAt())).isInstanceOf(ContentException.class);
        assertThatThrownBy(() -> articles.manage(ID, RESTORE, first.changedAt())).isInstanceOf(ContentException.class);
        assertThat(trashed().changedAt()).isGreaterThan(first.changedAt());
    }

    @Test
    void projectAndSeriesRemovalDetachesTrashedCopiesWithoutExtendingRetention() {
        var column = series.save(null, "回收测试专栏", "", 0);
        var article = post("回收测试");
        article.project = "needle";
        article.seriesId = column.id();
        var counts = projects.recordCounts();
        var live = articles.save(article, true, null, false);
        articles.manage(ID, DELETE, live.changedAt());
        var item = trashed();
        assertThat(projects.recordCounts()).containsExactlyInAnyOrderElementsOf(counts);
        assertThat(series.managedChapters(column.id())).isEmpty();
        assertThat(series.counts()).noneMatch(c -> c.id().equals(column.id()));
        assertThat(series.published()).noneMatch(c -> c.id().equals(column.id()));
        series.delete(column.id(), column.revision());
        assertThat(series.candidates("回收测试", 1).items()).isEmpty();
        portfolio.deleteProject("needle", portfolio.view().revision());
        var detached = trashed();
        assertThat(detached.published().purgeAt).isEqualTo(item.published().purgeAt);
        articles.manage(ID, RESTORE, detached.changedAt());
        var restored = articles.edit(ID).published();
        assertThat(restored.project).isNull();
        assertThat(restored.seriesId).isNull();
        assertThat(restored.withdrawn).isTrue();
    }

    @Test
    void cleanupDeletesOnlyDueRowsAndCascadesToHistoryAndImageLinks() {
        var live = articles.save(post("原稿"), true, null, null);
        var draft = articles.save(post("修改"), false, live.changedAt(), null);
        articles.manage(ID, DELETE, draft.changedAt());
        long deadline = trashed().draft().purgeAt;
        mapper.purgeExpired(deadline - 1);
        assertThat(trashed().published()).isNotNull();
        articles.manage(ID, RESTORE, trashed().changedAt());
        mapper.purgeExpired(deadline);
        assertThat(articles.edit(ID).draft()).isNotNull();
        articles.manage(ID, DELETE, articles.edit(ID).changedAt());
        db.update("UPDATE article SET purge_at = 1 WHERE id = ?", ID);
        articles.purgeExpired();
        articles.purgeExpired();
        assertThat(articles.list(1, TRASH).total()).isZero();
        assertThat(mapper.versions(ID, true)).isEmpty();
        assertThat(images.usages()).noneMatch(u -> u.url().equals(IMAGE));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM article_revision WHERE article_row = ?",
                Long.class, live.published().rowId)).isZero();
        assertThat(articles.edit("build-a-search-engine").published()).isNotNull();
    }
}
