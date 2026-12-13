package io.github.lvpgit.blog.service;

import java.util.List;

import io.github.lvpgit.blog.entity.Article;
import io.github.lvpgit.blog.entity.Portfolio;
import io.github.lvpgit.blog.entity.Project;
import io.github.lvpgit.blog.exception.ContentException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class BlogServiceTest {
    @Autowired ArticleService articles;
    @Autowired PortfolioService portfolio;

    private Article post(String id, String title) {
        var article = new Article();
        article.id = id;
        article.title = title;
        article.body = "正文";
        return article;
    }

    @Test
    void privateDraftDoesNotEnterSearchOrPublicFeed() {
        var draft = post("draft", "未公开的笔记");
        draft.body = "";
        var saved = articles.save(draft, false, null);
        assertThat(articles.published("未公开")).isEmpty();
        assertThatThrownBy(() -> articles.detail("draft"))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.NOT_FOUND));
        assertThat(articles.edit("draft").draft().title).isEqualTo(draft.title);
        var release = articles.save(post("draft", "可见的笔记"), true, saved.changedAt());
        assertThat(release.draft()).isNull();
        assertThat(articles.detail("draft").project).isNull();
        assertThat(articles.published("可见的笔记")).singleElement().matches(a -> a.body == null);
    }

    @Test
    void updatingPublishedContentKeepsTheDateAndAllowsClearingTheProject() {
        var original = articles.edit("build-a-search-engine");
        var revision = post("build-a-search-engine", "稍后发布");
        var draft = articles.save(revision, false, original.changedAt());
        assertThat(articles.detail(revision.id).title).isEqualTo(original.published().title);
        assertThat(articles.published("稍后发布")).isEmpty();
        var published = articles.save(revision, true, draft.changedAt());
        assertThat(published.published().date).isEqualTo(original.published().date);
        assertThat(articles.detail(revision.id).project).isNull();
        assertThat(articles.edit(revision.id).draft()).isNull();
    }

    @Test
    void staleVersionCannotReplaceAnotherSave() {
        var saved = articles.save(post("lock", "第一版"), false, null);
        articles.save(post("lock", "新版"), false, saved.changedAt());
        assertThatThrownBy(() -> articles.save(post("lock", "冲突"), true, saved.changedAt()))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.CONFLICT));
        assertThat(articles.edit("lock").draft().title).isEqualTo("新版");
    }

    @Test
    void staleProjectEditCannotOverwriteNewerProfile() {
        var prior = portfolio.view();
        var profile = new Portfolio.Profile("昵称", "", "", List.of("Java"), "", "", "", "");
        var updated = portfolio.saveProfile(profile, prior.revision());
        var project = new Project();
        project.id = "stale";
        project.name = "Stale";
        assertThatThrownBy(() -> portfolio.saveProject(project, true, prior.revision()))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.CONFLICT));
        var after = portfolio.view();
        assertThat(after.revision()).isEqualTo(updated.revision());
        assertThat(after.profile()).isEqualTo(profile);
        assertThat(after.projects()).noneMatch(p -> p.id.equals(project.id));
    }

    @Test
    void projectIdentitySurvivesRenamingAndProfileUpdates() {
        var prior = portfolio.view();
        var project = new Project();
        project.id = "river";
        project.name = "River";
        var added = portfolio.saveProject(project, true, prior.revision());
        var record = post("where", "新记录");
        record.project = project.id;
        articles.save(record, true, null);
        project.name = "Riverbank";
        var edited = portfolio.saveProject(project, false, added.revision());
        var profile = new Portfolio.Profile("昵称", "", "", List.of("Go"), "", "", "", "");
        var result = portfolio.saveProfile(profile, edited.revision());
        assertThat(result.profile()).isEqualTo(profile);
        assertThat(result.featuredId()).isEqualTo(project.id);
        assertThat(articles.published("Riverbank 新记录")).singleElement().matches(a -> a.id.equals("where"));
    }
}
