package io.github.lvpgit.blog.module.article.service;

import java.util.List;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.SeriesDetail;
import io.github.lvpgit.blog.module.article.entity.Article;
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
class SeriesServiceTest {
    @Autowired SeriesService series;
    @Autowired ArticleService articles;
    @Autowired PortfolioService portfolio;
    @Autowired ProjectService projects;

    private Article chapter(String id, String seriesId) {
        var post = new Article();
        post.id = id;
        post.title = "章节 " + id;
        post.body = "正文 " + id;
        post.seriesId = seriesId;
        return post;
    }

    @Test
    void draftAndPrivateChaptersNeverRevealAnEmptySeries() {
        var id = series.save(null, " 检索原理 ", " 示例 ", 0).id();
        articles.save(chapter("planned", id), false, null, null);
        var post = chapter("index", id);
        post.project = "needle";
        var item = articles.save(post, true, null, false);
        var project = projects.detail("needle").project();
        project.hidden = true;
        var hidden = portfolio.saveProject(project, false, portfolio.view().revision(), null);
        assertThat(hidden.series()).isEmpty();
        assertThat(articles.sitemap().series()).isEmpty();
        assertThatThrownBy(() -> series.detail(id)).isInstanceOfSatisfying(ContentException.class,
                e -> assertThat(e.reason).isEqualTo(NOT_FOUND));
        assertThat(series.navigation(id, "planned").series().total()).isOne();
        assertThat(articles.edit("index").published().seriesId).isEqualTo(id);

        project.hidden = false;
        var visible = portfolio.saveProject(project, false, hidden.revision(), null);
        assertThat(visible.series()).singleElement().matches(s -> s.name().equals("检索原理") && s.total() == 1);
        assertThat(articles.sitemap().series()).containsExactly(id);
        assertThat(series.detail(id).summary()).isEqualTo("示例");
        assertThat(articles.detail("index").article().project).isEqualTo("needle");
        articles.manage("index", WITHDRAW, item.changedAt());
        assertThat(portfolio.view().series()).isEmpty();
    }

    @Test
    void orderedChaptersOverrideProjectNeighborsAndKeepPositionsAfterEditingOrWithdrawal() {
        var id = series.save(null, "教程", "", 0).id();
        for (var key : List.of("a", "b", "c")) articles.save(chapter(key, id), true, null, null);
        var existing = articles.edit("b");
        series.arrange(id, List.of("a", "b", "c"), List.of("c", "b", "a"));
        assertThat(articles.edit("b").changedAt()).isEqualTo(existing.changedAt());
        assertThat(articles.detail("c").previous()).isNull();
        assertThat(articles.detail("a").next()).isNull();
        var post = chapter("b", id);
        post.project = "needle";
        var edited = articles.save(post, true, existing.changedAt(), false);
        var middle = articles.detail("b");
        assertThat(middle.series()).isEqualTo(new SeriesDetail.Position("教程", 2, 3));
        assertThat(middle.previous().id()).isEqualTo("c");
        assertThat(middle.next().id()).isEqualTo("a");
        assertThat(articles.edit("b").seriesPosition()).isEqualTo(2);
        articles.manage("b", WITHDRAW, edited.changedAt());
        assertThat(articles.detail("c").next().id()).isEqualTo("a");
        assertThat(articles.detail("a").series().number()).isEqualTo(2);
        assertThat(series.navigation(id, "b").series().number()).isEqualTo(2);
        articles.save(post, true, articles.edit("b").changedAt(), false);
        assertThat(series.detail(id).chapters()).extracting(SeriesDetail.Chapter::id).containsExactly("c", "b", "a");
        assertThat(series.navigation(id, "new").previous().id()).isEqualTo("a");
    }

    @Test
    void movingADraftOnlyTakesEffectOnPublicationAndRestoringRespectsDeletedSeries() {
        var source = series.save(null, "第一册", "", 0);
        var target = series.save(null, "第二册", "", 0);
        var first = articles.save(chapter("intro", source.id()), true, null, null);
        var old = articles.history("intro").getFirst();
        assertThat(old.seriesName()).isEqualTo(source.name());
        var draft = articles.save(chapter("intro", target.id()), false, first.changedAt(), null);
        assertThat(articles.detail("intro").article().seriesId).isEqualTo(source.id());
        var second = articles.save(draft.draft(), true, draft.changedAt(), null);
        assertThat(articles.sitemap().series()).containsExactly(target.id());
        var restored = articles.restore("intro", old.id(), second.changedAt(), false);
        assertThat(restored.draft().seriesId).isEqualTo(source.id());
        series.delete(source.id(), source.revision());
        var current = articles.edit("intro");
        assertThat(current.draft().seriesId).isNull();
        assertThat(articles.restore("intro", old.id(), current.changedAt(), true).draft().seriesId).isNull();
        series.delete(target.id(), target.revision());
        assertThat(articles.detail("intro").series()).isNull();
        assertThat(articles.history("intro")).hasSize(2);
    }

    @Test
    void arrangingExistingPostsPreservesSeparateDraftsAndRejectsStaleEdits() {
        var id = series.save(null, "测试", "", 0).id();
        var other = series.save(null, "其他", "", 0).id();
        var first = articles.save(chapter("a", null), true, null, null);
        var draft = articles.save(chapter("a", other), false, first.changedAt(), null);
        var current = List.of("a");
        series.arrange(id, List.of(), current);
        assertThat(articles.edit("a").draft().seriesId).isEqualTo(other);
        assertThat(articles.detail("a").article().seriesId).isEqualTo(id);
        assertThat(articles.history("a")).hasSize(1);
        assertThatThrownBy(() -> articles.save(chapter("a", null), true, draft.changedAt(), null))
                .isInstanceOf(ContentException.class);
        assertThatThrownBy(() -> series.arrange(id, List.of(), List.of())).isInstanceOfSatisfying(ContentException.class,
                e -> assertThat(e.reason).isEqualTo(CONFLICT));
        assertThatThrownBy(() -> series.arrange(id, current, List.of("a", "a")))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(INVALID));
        assertThatThrownBy(() -> series.arrange(other, List.of(), current)).isInstanceOf(ContentException.class);
        assertThatThrownBy(() -> articles.save(chapter("c", "missing"), false, null, null)).isInstanceOf(ContentException.class);
        series.arrange(id, current, List.of());
        assertThat(articles.detail("a").article().seriesId).isNull();
    }
}
