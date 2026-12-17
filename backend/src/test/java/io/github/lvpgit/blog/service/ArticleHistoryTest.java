package io.github.lvpgit.blog.service;

import java.util.List;

import io.github.lvpgit.blog.dto.RevisionSummary;
import io.github.lvpgit.blog.entity.Article;
import io.github.lvpgit.blog.exception.ContentException;
import io.github.lvpgit.blog.mapper.ArticleMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.exception.ContentException.Reason.*;
import static io.github.lvpgit.blog.service.ArticleService.Action.*;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ArticleHistoryTest {
    @Autowired ArticleService articles;
    @Autowired ArticleMapper mapper;
    @Autowired PortfolioService portfolio;

    private Article post(String title) {
        var post = new Article();
        post.id = "history";
        post.title = title;
        post.body = "正文 " + title;
        return post;
    }

    @Test
    void onlyPublishingCreatesSnapshotsAndRestoringKeepsTheLivePageUnchanged() {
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
        assertThat(mapper.referencesPublishedImage("/api/media/old.png")).isFalse();
        var republished = articles.save(restored.draft(), true, restored.changedAt(), false);
        assertThat(republished.published().pinned).isTrue();
        assertThat(republished.published().date).isEqualTo(first.published().date);
        assertThat(articles.history(original.id)).hasSize(3);
        assertThat(mapper.referencesPublishedImage("/api/media/old.png")).isTrue();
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
        articles.save(post("同名新文章"), true, null, null);
        assertThat(articles.history("history")).singleElement().matches(item -> item.title().equals("同名新文章"));
        assertThatThrownBy(() -> articles.revision("history", revision.id()))
                .isInstanceOfSatisfying(ContentException.class, e -> assertThat(e.reason).isEqualTo(NOT_FOUND));
    }
}
