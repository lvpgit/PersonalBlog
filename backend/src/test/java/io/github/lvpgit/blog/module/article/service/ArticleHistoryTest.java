package io.github.lvpgit.blog.module.article.service;

import java.util.List;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.RevisionSummary;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.mapper.ArticleMapper;
import io.github.lvpgit.blog.module.media.mapper.ImageMapper;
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
class ArticleHistoryTest {
    @Autowired ArticleService articles;
    @Autowired ArticleMapper mapper;
    @Autowired ImageMapper images;
    @Autowired PortfolioService portfolio;

    private Article post(String title) {
        var post = new Article();
        post.id = "history";
        post.title = title;
        post.body = "正文 " + title;
        return post;
    }

    @Test
    void restoringPublishedRevisionsKeepsTheLivePageUnchanged() {
        var original = post("初稿");
        original.tags = List.of("数据", "Java");
        original.summary = "早期的摘要";
        original.project = "needle";
        original.body = "旧版 ![图](/api/media/old.png)";
        var draft = articles.save(original, false, null, null);
        assertThat(articles.history(original.id)).isEmpty();
        var first = articles.save(original, true, draft.changedAt(), false);
        articles.manage(original.id, PIN, first.changedAt());
        var next = articles.save(post("修订版"), true, articles.edit(original.id).changedAt(), null);
        var history = articles.history(original.id);
        assertThat(history).extracting(RevisionSummary::title).containsExactly("修订版", "初稿");
        var oldest = history.getLast();
        assertThat(oldest.publishedAt()).isEqualTo(first.changedAt());
        assertThat(oldest.projectName()).isEqualTo("Needle");

        var restored = articles.restore(original.id, oldest.id(), next.changedAt(), false);
        assertThat(restored.changedAt()).isGreaterThan(next.changedAt());
        assertThat(restored.draft()).usingRecursiveComparison()
                .comparingOnlyFields("title", "summary", "project", "tags", "body", "date").isEqualTo(original);
        assertThat(articles.history(original.id)).isEqualTo(history);
        assertThat(articles.detail(original.id).article().title).isEqualTo("修订版");
        assertThat(articles.published("早期的摘要")).isEmpty();
        assertThat(images.isPublic("/api/media/old.png")).isFalse();
        var republished = articles.save(restored.draft(), true, restored.changedAt(), false);
        assertThat(republished.published().pinned).isTrue();
        assertThat(republished.published().date).isEqualTo(first.published().date);
        assertThat(articles.history(original.id)).hasSize(3);
        assertThat(images.isPublic("/api/media/old.png")).isTrue();
    }

    @Test
    void autosavesCoalesceButProtectAnAccidentalDeletionAndRestoringCanBeUndone() {
        var first = articles.save(post("第一稿"), false, null, null, true);
        var next = articles.save(post("添加内容"), false, first.changedAt(), null, true);
        var full = post("添加内容");
        full.body = "重要的一段正文".repeat(20);
        full.tags = List.of("写作", "恢复");
        full.project = "needle";
        var before = articles.save(full, false, next.changedAt(), null, true);
        assertThat(articles.history("history", true)).singleElement().satisfies(v -> {
            assertThat(v.title()).isEqualTo("第一稿");
            assertThat(v.savedAt()).isEqualTo(first.changedAt());
            assertThat(v.publishedAt()).isNull();
        });

        var cut = articles.save(post("误删"), false, before.changedAt(), null, true);
        var revision = articles.history("history", true).getFirst();
        assertThat(revision.projectName()).isEqualTo("Needle");
        assertThat(articles.history("history")).isEmpty();
        assertThatThrownBy(() -> articles.detail("history")).isInstanceOf(ContentException.class);
        assertThatThrownBy(() -> articles.restore("history", revision.id(), before.changedAt(), true))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
        assertThatThrownBy(() -> articles.restore("history", revision.id(), cut.changedAt(), false))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
        var restored = articles.restore("history", revision.id(), cut.changedAt(), true);
        assertThat(restored.draft().body).isEqualTo(full.body);
        assertThat(restored.draft().tags).isEqualTo(full.tags);
        assertThat(restored.published()).isNull();
        assertThat(articles.history("history", true)).extracting(RevisionSummary::title)
                .containsExactly("误删", "添加内容", "第一稿");
        var same = articles.save(full, false, restored.changedAt(), null);
        assertThat(same.changedAt()).isEqualTo(restored.changedAt());
        assertThat(articles.history("history", true)).hasSize(3);
        articles.save(full, true, same.changedAt(), false);
        assertThat(articles.history("history", true)).containsExactlyElementsOf(articles.history("history"));
        assertThatThrownBy(() -> articles.revision("history", revision.id())).isInstanceOf(ContentException.class);
    }

    @Test
    void automaticChangesStartANewSnapshotAfterFiveMinutes() {
        var first = articles.save(post("第一段"), false, null, null, true);
        var current = articles.save(post("第二段"), false, first.changedAt(), null, true);
        var draft = current.draft();
        draft.changedAt = first.changedAt() + 300_000;
        mapper.updateById(draft);
        articles.save(post("第三段"), false, draft.changedAt, null, true);
        assertThat(articles.history("history", true)).extracting(RevisionSummary::title)
                .containsExactly("第二段", "第一段");
    }

    @Test
    void manualDraftHistoryHasItsOwnLimitAndDisappearsWhenDiscarded() {
        var published = articles.save(post("公开内容"), true, null, null);
        var current = published;
        for (int i = 0; i <= 12; i++) {
            current = articles.save(post("修改 " + i), false, current.changedAt(), null);
        }
        var list = articles.history("history", true);
        assertThat(list).hasSize(11);
        assertThat(list.getFirst().title()).isEqualTo("公开内容");
        assertThat(list.get(1).title()).isEqualTo("修改 11");
        assertThat(list.getLast().title()).isEqualTo("修改 2");
        assertThat(articles.history("history")).containsExactly(list.getFirst());
        assertThat(articles.detail("history").article().title).isEqualTo("公开内容");
        articles.manage("history", DISCARD_DRAFT, current.changedAt());
        assertThat(articles.history("history", true)).containsExactly(list.getFirst());
    }

    @Test
    void restoreChecksTheVersionAndRequiresConfirmationForAnExistingDraft() {
        var first = articles.save(post("一"), true, null, null);
        var revisionId = articles.history("history").getFirst().id();
        var draft = articles.save(post("待发布内容"), false, first.changedAt(), null);
        assertThatThrownBy(() -> articles.restore("history", revisionId, first.changedAt(), true))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
        assertThatThrownBy(() -> articles.restore("history", revisionId, draft.changedAt(), false))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
        assertThat(articles.edit("history").draft().title).isEqualTo("待发布内容");
        var restored = articles.restore("history", revisionId, draft.changedAt(), true);
        assertThat(restored.draft().title).isEqualTo("一");
        assertThatThrownBy(() -> articles.save(post("过期草稿"), false, draft.changedAt(), null))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
    }

    @Test
    void restoringDoesNotPublishWithdrawnWorkOrRecreateDeletedProjects() {
        var id = "build-a-search-engine";
        var first = articles.history(id).getFirst();
        var project = portfolio.manage().projects().stream().filter(p -> p.id.equals(first.project())).findFirst().orElseThrow();
        project.hidden = true;
        var hidden = portfolio.saveProject(project, false, portfolio.view().revision(), null);
        var restored = articles.restore(id, first.id(), articles.edit(id).changedAt(), false);
        assertThat(restored.draft().project).isEqualTo(project.id);
        assertThatThrownBy(() -> articles.detail(id)).isInstanceOf(ContentException.class);

        portfolio.deleteProject(project.id, hidden.revision());
        var detached = articles.restore(id, first.id(), articles.edit(id).changedAt(), true);
        assertThat(detached.draft().project).isNull();
        assertThat(detached.published().withdrawn).isTrue();
        assertThat(articles.revision(id, first.id()).project).isEqualTo(project.id);
        assertThat(articles.history(id)).containsExactly(first);
        assertThatThrownBy(() -> articles.detail(id)).isInstanceOf(ContentException.class);
    }

    @Test
    void revisionsBelongOnlyToTheirArticleAndAreDeletedWithIt() {
        var published = articles.save(post("一"), true, null, null);
        var revision = articles.history("history").getFirst();
        assertThatThrownBy(() -> articles.revision("build-a-search-engine", revision.id()))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(NOT_FOUND));
        articles.manage("history", DELETE, published.changedAt());
        assertThat(articles.history("history")).isEmpty();
        assertThatThrownBy(() -> articles.save(post("同名新文章"), true, null, null))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(CONFLICT));
        articles.manage("history", PURGE, mapper.versions("history", true).getFirst().changedAt);
        articles.save(post("同名新文章"), true, null, null);
        assertThat(articles.history("history")).singleElement().matches(item -> item.title().equals("同名新文章"));
        assertThatThrownBy(() -> articles.revision("history", revision.id()))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(NOT_FOUND));
    }
}
