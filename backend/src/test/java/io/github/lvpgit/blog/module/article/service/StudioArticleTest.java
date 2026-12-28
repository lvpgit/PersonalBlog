package io.github.lvpgit.blog.module.article.service;

import java.time.LocalDate;
import java.util.List;

import io.github.lvpgit.blog.module.article.dto.LinkSource;
import io.github.lvpgit.blog.module.article.dto.SeriesDetail;
import io.github.lvpgit.blog.module.article.dto.StudioPage;
import io.github.lvpgit.blog.module.article.dto.StudioPage.Filter;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.mapper.ArticleMapper;
import io.github.lvpgit.blog.module.project.dto.ProjectDetail;
import io.github.lvpgit.blog.module.project.entity.Project;
import io.github.lvpgit.blog.module.project.mapper.ProjectMapper;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import io.github.lvpgit.blog.module.statistics.mapper.StatsMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class StudioArticleTest {
    @Autowired ArticleMapper mapper;
    @Autowired ArticleService articles;
    @Autowired SeriesService series;
    @Autowired ProjectMapper projects;
    @Autowired ProjectService projectService;
    @Autowired StatsMapper stats;

    private Article post(String id, boolean draft, String tag) {
        var article = new Article();
        article.id = id;
        article.title = "管理样本 " + id;
        article.tags = List.of(tag);
        article.date = LocalDate.of(2030, 1, 1);
        article.body = "不应进入搜索的正文";
        article.draft = draft;
        article.changedAt = 100;
        return article;
    }

    @Test
    void linkSourcesOnlyReadPublicVersionsAndFetchBodiesInBatches() {
        var seriesId = series.save(null, "公开引用来源", "", 0).id();
        var project = new Project();
        project.id = "source-project";
        project.name = "来源项目";
        projects.insert(project);
        var live = post("source-live", false, "发布稿");
        live.body = "[记录](/articles/one)";
        live.project = project.id;
        live.seriesId = seriesId;
        mapper.insert(live);
        var draft = post(live.id, true, "新稿");
        draft.body = "作者还没发布的内容";
        draft.changedAt++;
        mapper.insert(draft);
        var withdrawn = post("source-withdrawn", false, "已撤回");
        withdrawn.withdrawn = true;
        mapper.insert(withdrawn);
        var trash = post("source-trash", false, "回收站");
        trash.purgeAt = System.currentTimeMillis() + 60_000;
        mapper.insert(trash);
        var entry = articles.edit(live.id);
        assertThat(entry.changedAt()).isEqualTo(draft.changedAt);
        assertThat(entry.publishedVersion()).isEqualTo(live.changedAt);
        var ids = List.of(live.id, withdrawn.id, trash.id, "absent");
        var metadata = new LinkSource(live.id, live.title, project.id, seriesId, live.changedAt, null);
        assertThat(articles.linkSources(null)).contains(metadata).allMatch(source -> source.body() == null);
        assertThat(articles.linkSources(ids))
                .containsExactly(new LinkSource(live.id, live.title, project.id, seriesId, live.changedAt, live.body));
        project.hidden = true;
        projects.updateById(project);
        assertThat(articles.linkSources(null)).doesNotContain(metadata);
        assertThat(articles.linkSources(ids)).isEmpty();
    }

    @Test
    void checksPublishedVersionsAndChangesInProjectAndSeriesVisibility() {
        var column = series.save(null, "站内引用", "", 0);
        var project = new Project();
        project.id = "link-project";
        project.name = "引用测试项目";
        project.hidden = true;
        projects.insert(project);
        var live = post("link-live", false, "引用");
        live.project = project.id;
        live.seriesId = column.id();
        mapper.insert(live);
        mapper.insert(post(live.id, true, "新稿未关联项目"));
        mapper.insert(post("link-draft", true, "未发布"));
        var withdrawn = post("link-withdrawn", false, "已撤回");
        withdrawn.withdrawn = true;
        withdrawn.seriesId = column.id();
        mapper.insert(withdrawn);
        var trashed = post("link-trash", false, "回收站");
        trashed.purgeAt = System.currentTimeMillis() + 60_000;
        mapper.insert(trashed);

        var paths = List.of("/articles/link-live", "/articles/link-live", "/articles/link-draft",
                "/articles/link-trash", "/articles/link-withdrawn", "/projects/link-project",
                "/series/" + column.id(), "/articles/link-missing", "/projects/link-missing", "/series/link-missing");
        assertThat(articles.checkLinks(paths)).hasSize(9)
                .containsEntry("/articles/link-live", "hidden")
                .containsEntry("/articles/link-draft", "draft")
                .containsEntry("/articles/link-trash", "trash")
                .containsEntry("/articles/link-withdrawn", "withdrawn")
                .containsEntry("/projects/link-project", "hidden")
                .containsEntry("/series/" + column.id(), "empty")
                .containsEntry("/articles/link-missing", "missing")
                .containsEntry("/projects/link-missing", "missing")
                .containsEntry("/series/link-missing", "missing");
        project.hidden = false;
        projects.updateById(project);
        assertThat(articles.checkLinks(paths))
                .containsEntry("/articles/link-live", "public")
                .containsEntry("/series/" + column.id(), "public")
                .containsEntry("/projects/link-project", "public");
    }

    @Test
    void sortsBeforePagingAndUsesPublishedMetricsForEditedArticles() {
        for (int i = 1; i <= 21; i++) {
            var entry = post("sort-" + i, false, "管理排序");
            entry.changedAt = i;
            entry.date = LocalDate.of(2030, 1, i);
            mapper.insert(entry);
        }
        var draft = post("sort-2", true, "管理排序");
        draft.date = LocalDate.of(2031, 1, 1);
        mapper.insert(draft);
        mapper.insert(post("sort-draft", true, "管理排序"));
        stats.increment(draft.date, "/articles/sort-2");
        stats.increment(draft.date.minusDays(1), "/articles/sort-2");
        stats.increment(draft.date, "/articles/sort-1");

        var oldest = articles.list(1, new Filter("all", "", "", "管理排序", "", "old"));
        assertThat(oldest.items().getFirst().published().id).isEqualTo("sort-1");
        assertThat(oldest.items().getLast().published().id).isEqualTo("sort-21");
        var dates = articles.list(1, new Filter("all", "", "", "管理排序", "", "published"));
        assertThat(dates.items().getFirst().published().id).isEqualTo("sort-21");
        var popular = new Filter("all", "", "", "管理排序", "", "views");
        var page = articles.list(1, popular);
        assertThat(page.items().getFirst().draft().id).isEqualTo("sort-2");
        assertThat(page.items().getFirst().published().views).isEqualTo(2L);
        assertThat(page.items().get(1).published().id).isEqualTo("sort-1");
        assertThat(articles.list(2, popular).items().getLast().draft().id).isEqualTo("sort-draft");
    }

    @Test
    void pagesByIdWithStableTiesAndClampsAfterDeletion() {
        var filter = new Filter("all", "", "", "管理分页", "");
        for (int i = 10; i <= 30; i++) mapper.insert(post("page-" + i, false, "管理分页"));
        var draft = post("page-10", true, "管理分页");
        draft.changedAt = 101;
        mapper.insert(draft);

        var first = articles.list(1, filter);
        assertThat(first.total()).isEqualTo(21);
        assertThat(first.items()).hasSize(20).allMatch(e -> e.published().body == null);
        assertThat(first.items().getFirst().draft().body).isNull();
        assertThat(first.items().getFirst().changedAt()).isEqualTo(101);
        assertThat(first.items().getFirst().published().id).isEqualTo("page-10");
        assertThat(first.items().getLast().published().id).isEqualTo("page-12");
        var last = articles.list(999, filter);
        assertThat(last.page()).isEqualTo(2);
        assertThat(last.items()).singleElement().satisfies(e -> assertThat(e.published().id).isEqualTo("page-11"));
        articles.manage("page-11", ArticleService.Action.DELETE, 100);
        assertThat(articles.list(2, filter).page()).isOne();
    }

    @Test
    void returnsOnlyUnassignedPublicationsAndPagesByTitle() {
        var column = series.save(null, "分页目录", "", 0);
        for (int i = 10; i < 33; i++) {
            var article = post("candidate-" + i, i == 31, "专栏候选");
            if (i >= 31) article.seriesId = column.id();
            article.project = "needle";
            mapper.insert(article);
        }
        var draft = post("candidate-32", true, "专栏候选");
        draft.project = "needle";
        draft.seriesId = column.id();
        mapper.insert(draft);
        assertThat(series.counts()).contains(new SeriesDetail.Counts(column.id(), 2, 1, 0, 2));
        assertThat(series.candidates("CANDIDATE-", 1).items()).hasSize(20);
        assertThat(series.candidates("candidate-", 1).more()).isTrue();
        var last = series.candidates("candidate-", 2);
        assertThat(last.more()).isFalse();
        assertThat(last.items()).extracting(SeriesDetail.ManagedChapter::id).containsExactly("candidate-10");
        assertThat(series.candidates("candidate-3", 1).items()).extracting(SeriesDetail.ManagedChapter::id)
                .containsExactly("candidate-30");
    }

    @Test
    void matchesTheSameVersionAcrossCollectionsAndCountsEachArticleOnce() {
        var left = series.save(null, "原目录", "", 0).id();
        var right = series.save(null, "新目录", "", 0).id();
        var original = post("cross-list", false, "原标签");
        original.project = "needle";
        original.seriesId = left;
        mapper.insert(original);
        var draft = post(original.id, true, "新标签");
        draft.project = "rill";
        draft.seriesId = right;
        mapper.insert(draft);

        var matches = articles.list(1, new Filter("all", "needle", left, "", ""));
        assertThat(matches.total()).isOne();
        assertThat(matches.items()).singleElement().satisfies(item -> {
            assertThat(item.published().project).isEqualTo("needle");
            assertThat(item.draft().project).isEqualTo("rill");
        });
        assertThat(articles.list(1, new Filter("all", "rill", right, "", "")).total()).isOne();
        assertThat(articles.list(1, new Filter("all", "needle", right, "", "")).total()).isZero();
        assertThat(articles.list(1, new Filter("all", "", left, "新标签", "")).total()).isZero();
        assertThat(articles.list(1, new Filter("draft", "needle", left, "", "")).total()).isZero();
        assertThat(articles.list(1, new Filter("published", "rill", right, "", "")).total()).isZero();

        var both = post("same-list", false, "同专栏");
        both.seriesId = left;
        mapper.insert(both);
        var edit = post(both.id, true, "同专栏");
        edit.seriesId = left;
        mapper.insert(edit);
        assertThat(series.counts()).contains(new SeriesDetail.Counts(left, 2, 2, 0, 1),
                                            new SeriesDetail.Counts(right, 1, 0, 0, 1));
        var all = articles.list(1, new Filter("all", "", left, "", ""));
        assertThat(all.total()).isEqualTo(2);
        assertThat(all.items()).hasSize(2);
    }

    @Test
    void filtersTheDisplayedVersionAndCountsVisibilityIndependently() {
        var all = new Filter("all", "", "", "", "");
        var before = articles.list(1, all).counts();
        var project = new Project();
        project.id = "studio-test";
        project.name = "管理用隐藏项目";
        project.hidden = true;
        projects.insert(project);
        var column = series.save(null, "管理用专栏", "", 0);

        var live = post("pair", false, "StudioTag");
        live.title = "原始名称 50%_";
        live.project = project.id;
        live.seriesId = column.id();
        live.pinned = live.featured = true;
        mapper.insert(live);
        var changed = post("pair", true, "studiotag");
        changed.title = "DraftTitle";
        mapper.insert(changed);
        var withdrawn = post("removed", false, "撤回标签");
        withdrawn.withdrawn = true;
        withdrawn.seriesId = column.id();
        mapper.insert(withdrawn);
        var visible = post("visible", false, "公开标签");
        visible.featured = true;
        mapper.insert(visible);
        mapper.insert(post("draft-only", true, "仅草稿标签"));

        assertThat(projectService.recordCounts()).contains(new ProjectDetail.Counts(project.id, 1, 1));
        assertThat(series.counts()).contains(new SeriesDetail.Counts(column.id(), 2, 0, 2, 0));
        assertThat(series.managedChapters(column.id())).extracting(SeriesDetail.ManagedChapter::id)
                .containsExactly("pair", "removed");

        var page = articles.list(1, all);
        assertThat(page.tags()).contains("StudioTag", "studiotag", "撤回标签", "仅草稿标签").doesNotHaveDuplicates();
        assertThat(page.counts()).isEqualTo(new StudioPage.Counts(before.all() + 4, before.draft() + 2,
                before.published() + 2, before.withdrawn() + 1, before.visible() + 1, before.featured() + 1,
                before.pinned(), before.trash(), before.scheduled()));
        assertThat(page.total()).isEqualTo(page.counts().all());
        for (String keyword : List.of("原始名称", "管理用隐藏项目", "管理用专栏", "studiotag", "50%_")) {
            var hit = articles.list(1, new Filter("published", project.id, column.id(), "StudioTag", keyword));
            assertThat(hit.items()).singleElement().satisfies(e -> assertThat(e.draft().title).isEqualTo(changed.title));
        }
        assertThat(articles.list(1, new Filter("all", "_none", "_none", "studiotag", "原始名称")).total()).isOne();
        assertThat(articles.list(1, new Filter("draft", "", "", "studiotag", "DRAFTtitle")).total()).isOne();
        assertThat(articles.list(1, new Filter("withdrawn", "", "", "撤回标签", "")).total()).isOne();
        for (String keyword : List.of("DraftTitle", "不应进入搜索的正文", "50_%")) {
            var miss = articles.list(5, new Filter("published", "", "", "StudioTag", keyword));
            assertThat(miss.items()).isEmpty();
            assertThat(miss.page()).isOne();
            assertThat(miss.counts()).isEqualTo(page.counts());
        }
        assertThat(articles.list(1, new Filter("published", "", "", "studiotag", "")).total()).isZero();
    }
}
