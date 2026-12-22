package io.github.lvpgit.blog.integration;

import java.util.List;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.service.ArticleService;
import io.github.lvpgit.blog.module.auth.service.AdminService;
import io.github.lvpgit.blog.module.media.mapper.ImageMapper;
import io.github.lvpgit.blog.module.project.entity.Project;
import io.github.lvpgit.blog.module.project.mapper.ProjectMapper;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import io.github.lvpgit.blog.module.system.entity.Profile;
import io.github.lvpgit.blog.module.system.service.PortfolioService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.*;
import static io.github.lvpgit.blog.module.system.entity.Profile.ExperienceType.*;
import static io.github.lvpgit.blog.module.article.service.ArticleService.Action.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class BlogServiceTest {
    @Autowired ArticleService articles;
    @Autowired ImageMapper images;
    @Autowired ProjectMapper projectMapper;
    @Autowired PortfolioService portfolio;
    @Autowired ProjectService projects;
    @Autowired AdminService admin;

    private Article post(String id, String title) {
        var article = new Article();
        article.id = id;
        article.title = title;
        article.body = "正文";
        return article;
    }

    @Test
    void existingAccountIgnoresChangedOrMissingBootstrapCredentials() {
        var saved = admin.account();
        admin.initialize("another", java.util.UUID.randomUUID().toString());
        admin.initialize("", "");
        assertThat(admin.account()).usingRecursiveComparison().isEqualTo(saved);
    }

    @Test
    void siteCannotFeatureAHiddenProject() {
        var initial = portfolio.view();
        var project = initial.projects().getFirst();
        project.hidden = true;
        var hidden = portfolio.saveProject(project, false, initial.revision(), null);
        assertThatThrownBy(() -> portfolio.saveSite(hidden.site(), project.id, hidden.revision()))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.INVALID));
        assertThat(portfolio.view().featuredId()).isNotEqualTo(project.id);
    }

    @Test
    void profileExperiencesKeepTheAuthorsOrderAndCanBeRemoved() {
        var initial = portfolio.view();
        assertThat(initial.profile()).isNull();
        assertThat(initial.sampleProfile().name).isEqualTo("林舟");
        var profile = new Profile();
        profile.name = "小周";
        var first = new Profile.Experience(WORK, "2024 — 至今", "工程师", "示例公司", "开发检索服务", null, "平台团队");
        var second = new Profile.Experience(EDUCATION, "2020 — 2024", "软件工程", "示例大学", "", "本科", null);
        var third = new Profile.Experience(INTERNSHIP, "2023.07 — 09", "后端实习生", "示例公司", "实习", null, "数据平台");
        profile.experiences = List.of(first, second, third);
        var saved = portfolio.saveProfile(profile, initial.revision());
        assertThat(saved.sampleProfile()).isNull();
        assertThat(portfolio.view().sampleProfile()).isNull();
        assertThat(saved.profile().experiences).containsExactly(first, second, third);
        profile.experiences = List.of(second, first);
        var reordered = portfolio.saveProfile(profile, saved.revision());
        assertThat(portfolio.view().profile().experiences).containsExactly(second, first);
        profile.experiences = List.of();
        assertThatThrownBy(() -> portfolio.saveProfile(profile, saved.revision()))
                .isInstanceOf(ContentException.class);
        assertThat(portfolio.view().profile().experiences).containsExactly(second, first);
        portfolio.saveProfile(profile, reordered.revision());
        assertThat(portfolio.view().profile().experiences).isEmpty();
    }

    @Test
    void projectDetailsLoadSeparatelyAndFollowVisibility() {
        var project = projects.detail("needle").project();
        assertThat(project.searchDemo).isTrue();
        project.architecture = "架构说明";
        project.challenge = "技术难点";
        project.outcome = "项目成果";
        project.snippet = "a < b";
        var saved = portfolio.saveProject(project, true, portfolio.view().revision(), null);
        assertThat(projects.detail(project.id).project()).usingRecursiveComparison().isEqualTo(project);
        assertThat(portfolio.view().projects()).filteredOn(p -> p.id.equals(project.id))
                .singleElement().matches(p -> p.architecture.isEmpty() && p.snippet.isEmpty());
        project.hidden = true;
        portfolio.saveProject(project, false, saved.revision(), null);
        assertThatThrownBy(() -> projects.detail(project.id))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.NOT_FOUND));
        assertThat(portfolio.manage().projects()).filteredOn(p -> p.id.equals(project.id))
                .singleElement().matches(p -> p.snippet.equals(project.snippet));
    }

    @Test
    void leadAndMeasuredResultsBelongToTheProjectAndUseOnlyPublishedData() {
        var project = projects.detail("needle").project();
        var post = post("review", "系统复盘");
        post.project = project.id;
        var first = articles.save(post, true, null, false);
        project.leadArticleId = post.id;
        project.metrics = List.of(new Project.Metric("查询 P95", "80 ms → 30 ms", "相同数据集，预热后 1000 次查询"));
        var saved = portfolio.saveProject(project, false, portfolio.view().revision(), null);
        var detail = projects.detail(project.id).project();
        assertThat(detail.metrics).isEqualTo(project.metrics);
        assertThat(detail.leadArticleId).isEqualTo(post.id);
        assertThat(portfolio.view().projects()).filteredOn(p -> p.id.equals(project.id))
                .singleElement().matches(p -> p.leadArticleId == null && p.metrics.isEmpty());

        var draft = post(post.id, "草稿里的改动");
        var edited = articles.save(draft, false, first.changedAt(), null);
        assertThat(articles.detail("build-a-search-engine").projectLead().title()).isEqualTo(post.title);
        project.hidden = true;
        var hidden = portfolio.saveProject(project, false, saved.revision(), null);
        assertThatThrownBy(() -> articles.detail(post.id)).isInstanceOf(ContentException.class);
        assertThat(projects.previewRecords(project.id)).anyMatch(record -> record.title().equals(post.title));
        project.hidden = false;
        portfolio.saveProject(project, false, hidden.revision(), null);
        assertThat(articles.detail(post.id).projectLead().id()).isEqualTo(post.id);

        articles.save(draft, true, edited.changedAt(), null);
        assertThat(projects.detail(project.id).project().leadArticleId).isEmpty();
        assertThat(articles.detail(post.id).projectLead()).isNull();
    }

    @Test
    void draftsAndUnrelatedArticlesCannotBeSelectedForAProject() {
        var project = projects.detail("needle").project();
        var draft = post("private-review", "草稿");
        draft.project = project.id;
        articles.save(draft, false, null, null);
        articles.save(post("other", "独立文章"), true, null, null);
        for (var id : List.of(draft.id, "other", "missing")) {
            project.leadArticleId = id;
            assertThatThrownBy(() -> portfolio.saveProject(project, false, portfolio.view().revision(), null))
                    .isInstanceOf(ContentException.class).hasMessageContaining("代表文章");
        }
    }

    @Test
    void withdrawalAndDeletionRemoveTheLeadAndRepublishingDoesNotReinstateIt() {
        var project = projects.detail("needle").project();
        var post = post("release-note", "发布说明");
        post.project = project.id;
        var first = articles.save(post, true, null, false);
        project.leadArticleId = post.id;
        var saved = portfolio.saveProject(project, false, portfolio.view().revision(), null);
        articles.manage(post.id, WITHDRAW, first.changedAt());
        assertThat(projects.detail(project.id).project().leadArticleId).isEmpty();
        var live = articles.save(post, true, articles.edit(post.id).changedAt(), false);
        assertThat(articles.detail(post.id).projectLead()).isNull();
        portfolio.saveProject(project, false, saved.revision(), null);
        articles.manage(post.id, DELETE, live.changedAt());
        assertThat(projects.detail(project.id).project().leadArticleId).isEmpty();
    }

    @Test
    void privateDraftDoesNotEnterSearchOrPublicFeed() {
        var draft = post("draft", "未公开的笔记");
        draft.body = "";
        var saved = articles.save(draft, false, null, null);
        assertThat(articles.published("未公开")).isEmpty();
        assertThatThrownBy(() -> articles.detail("draft"))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.NOT_FOUND));
        assertThat(articles.edit("draft").draft().title).isEqualTo(draft.title);
        var release = articles.save(post("draft", "可见的笔记"), true, saved.changedAt(), null);
        assertThat(release.draft()).isNull();
        assertThat(articles.detail("draft").article().project).isNull();
        assertThat(articles.published("可见的笔记")).singleElement().matches(a -> a.body == null);
    }

    @Test
    void updatingPublishedContentKeepsTheDateAndAllowsClearingTheProject() {
        var original = articles.edit("build-a-search-engine");
        var revision = post("build-a-search-engine", "稍后发布");
        var draft = articles.save(revision, false, original.changedAt(), null);
        assertThat(articles.detail(revision.id).article().title).isEqualTo(original.published().title);
        assertThat(articles.published("稍后发布")).isEmpty();
        var published = articles.save(revision, true, draft.changedAt(), null);
        assertThat(published.published().date).isEqualTo(original.published().date);
        assertThat(articles.detail(revision.id).article().project).isNull();
        assertThat(articles.edit(revision.id).draft()).isNull();
    }

    @Test
    void staleVersionCannotReplaceAnotherSave() {
        var saved = articles.save(post("lock", "第一版"), false, null, null);
        articles.save(post("lock", "新版"), false, saved.changedAt(), null);
        assertThatThrownBy(() -> articles.save(post("lock", "冲突"), true, saved.changedAt(), null))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.CONFLICT));
        assertThat(articles.edit("lock").draft().title).isEqualTo("新版");
    }

    @Test
    void staleProjectEditCannotOverwriteNewerProfile() {
        var prior = portfolio.view();
        var profile = new Profile();
        profile.name = "昵称";
        profile.skills = List.of("Java");
        var updated = portfolio.saveProfile(profile, prior.revision());
        var project = new Project();
        project.id = "stale";
        project.name = "Stale";
        assertThatThrownBy(() -> portfolio.saveProject(project, true, prior.revision(), null))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.CONFLICT));
        var after = portfolio.view();
        assertThat(after.revision()).isEqualTo(updated.revision());
        assertThat(after.profile()).usingRecursiveComparison().isEqualTo(profile);
        assertThat(after.projects()).noneMatch(p -> p.id.equals(project.id));
    }

    @Test
    void missingVisibilityKeepsNewProjectsPrivateAndExistingProjectsUnchanged() {
        var project = new Project();
        project.id = "unfinished";
        project.name = "未完成项目";
        var before = portfolio.view();
        var added = portfolio.saveProject(project, false, before.revision(), null);
        assertThat(added.projects()).anyMatch(p -> p.id.equals(project.id) && p.hidden);
        assertThat(portfolio.view().projects()).noneMatch(p -> p.id.equals(project.id));
        assertThat(added.featuredId()).isEqualTo(before.featuredId());

        project.hidden = null;
        var edited = portfolio.saveProject(project, false, added.revision(), null);
        assertThatThrownBy(() -> projects.detail(project.id)).isInstanceOf(ContentException.class);
        project.hidden = false;
        var visible = portfolio.saveProject(project, false, edited.revision(), null);
        project.hidden = null;
        portfolio.saveProject(project, false, visible.revision(), null);
        assertThat(projects.detail(project.id).project().hidden).isFalse();
    }

    @Test
    void projectIdentitySurvivesRenamingAndProfileUpdates() {
        var prior = portfolio.view();
        var project = new Project();
        project.id = "river";
        project.name = "River";
        project.hidden = false;
        var added = portfolio.saveProject(project, true, prior.revision(), null);
        var record = post("where", "新记录");
        record.project = project.id;
        articles.save(record, true, null, false);
        project.name = "Riverbank";
        var edited = portfolio.saveProject(project, false, added.revision(), null);
        var profile = new Profile();
        profile.name = "昵称";
        profile.skills = List.of("Go");
        var result = portfolio.saveProfile(profile, edited.revision());
        assertThat(result.profile()).usingRecursiveComparison().isEqualTo(profile);
        assertThat(result.featuredId()).isEqualTo(project.id);
        assertThat(articles.published("Riverbank 新记录")).singleElement().matches(a -> a.id.equals("where"));
    }

    @Test
    void withdrawingWithADraftRetainsBothAndStaleCommandsFail() {
        var live = articles.save(post("note", "原稿"), true, null, null);
        var edited = articles.save(post("note", "修订"), false, live.changedAt(), null);
        articles.manage("note", WITHDRAW, edited.changedAt());
        var privateEntry = articles.edit("note");
        assertThat(privateEntry.published().withdrawn).isTrue();
        assertThat(privateEntry.published().title).isEqualTo("原稿");
        assertThat(privateEntry.draft().title).isEqualTo("修订");
        assertThat(articles.published("原稿")).isEmpty();
        assertThatThrownBy(() -> articles.manage("note", DELETE, edited.changedAt()))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.CONFLICT));
        articles.manage("note", DISCARD_DRAFT, privateEntry.changedAt());
        var kept = articles.edit("note");
        assertThat(kept.draft()).isNull();
        assertThat(kept.changedAt()).isGreaterThan(privateEntry.changedAt());
        assertThat(articles.published("原稿")).isEmpty();
        var restored = articles.save(kept.published(), true, kept.changedAt(), null);
        assertThat(articles.detail("note").article().date).isEqualTo(live.published().date);
        articles.manage("note", DELETE, restored.changedAt());
        assertThatThrownBy(() -> articles.edit("note")).isInstanceOfSatisfying(ContentException.class,
                e -> assertThat(e.reason).isEqualTo(ContentException.Reason.NOT_FOUND));
    }

    @Test
    void publishingAnEditPreservesPinAndFeature() {
        var saved = articles.save(post("pin", "第一版"), true, null, null);
        articles.manage("pin", PIN, saved.changedAt());
        articles.manage("pin", FEATURE, articles.edit("pin").changedAt());
        var updated = articles.save(post("pin", "第二版"), true, articles.edit("pin").changedAt(), null);
        assertThat(articles.detail("pin").article().pinned).isTrue();
        assertThat(articles.detail("pin").article().featured).isTrue();
        articles.manage("pin", UNPIN, updated.changedAt());
        articles.manage("pin", UNFEATURE, articles.edit("pin").changedAt());
        assertThat(articles.detail("pin").article().pinned).isFalse();
        assertThat(articles.detail("pin").article().featured).isFalse();
    }

    @Test
    void publishingChecksProjectVisibilityBeforeReplacingTheDraft() {
        var project = portfolio.view().projects().getFirst();
        var article = post("changes", "跨窗口修改");
        article.project = project.id;
        var draft = articles.save(article, false, null, null);
        assertThatThrownBy(() -> articles.save(article, true, draft.changedAt(), true))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.CONFLICT));
        assertThat(articles.edit(article.id).draft().title).isEqualTo(article.title);
        assertThat(articles.edit(article.id).published()).isNull();
        articles.save(article, true, draft.changedAt(), false);
        assertThat(articles.detail(article.id).article().title).isEqualTo(article.title);
    }

    @Test
    void visibilityCoversFeedDetailImagesAndRepresentativeProject() {
        var before = portfolio.view();
        var project = before.projects().stream().filter(p -> p.id.equals(before.featuredId())).findFirst().orElseThrow();
        var note = post("secret", "内部记录");
        note.project = project.id;
        note.body = "![示例](/api/media/private.png)";
        articles.save(note, true, null, project.hidden);
        var other = post("withdrawn", "已经撤回的文章");
        other.project = project.id;
        articles.manage(other.id, WITHDRAW, articles.save(other, true, null, false).changedAt());
        project.hidden = true;
        var admin = portfolio.saveProject(project, false, before.revision(), null);
        assertThat(admin.projects()).anyMatch(p -> p.id.equals(project.id) && p.hidden);
        assertThat(portfolio.view().projects()).noneMatch(p -> p.id.equals(project.id));
        assertThat(portfolio.view().featuredId()).isNotNull().isNotEqualTo(project.id);
        assertThat(articles.published("")).noneMatch(a -> project.id.equals(a.project));
        assertThat(articles.published("内部记录")).isEmpty();
        assertThatThrownBy(() -> articles.detail(note.id)).isInstanceOf(ContentException.class);
        assertThat(images.isPublic("/api/media/private.png")).isFalse();
        project.hidden = false;
        portfolio.saveProject(project, false, admin.revision(), null);
        assertThat(articles.detail(note.id).article().title).isEqualTo("内部记录");
        assertThat(images.isPublic("/api/media/private.png")).isTrue();
        assertThat(articles.published("已经撤回的文章")).isEmpty();
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void stalePublicationCountRollsBackTheProjectAndSiteRevisionTogether() {
        var before = portfolio.view();
        var detail = projects.detail("needle");
        var project = detail.project();
        project.hidden = true;

        assertThatThrownBy(() -> portfolio.saveProject(project, false, before.revision(), detail.records().size() + 1))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.CONFLICT));

        assertThat(portfolio.view().revision()).isEqualTo(before.revision());
        assertThat(projects.detail(project.id).project().hidden).isFalse();
    }

    @Test
    void projectVisibilityCountsOnlyCurrentPublishedRecords() {
        var project = new Project();
        project.id = "records";
        project.name = "项目记录";
        var created = portfolio.saveProject(project, false, portfolio.view().revision(), null);
        var article = post("released", "发布稿");
        article.project = project.id;
        var published = articles.save(article, true, null, true);
        articles.save(post(article.id, "改为独立笔记"), false, published.changedAt(), null);
        var other = post("retired", "已撤回");
        other.project = project.id;
        articles.manage(other.id, WITHDRAW, articles.save(other, true, null, true).changedAt());
        var draft = post("partial", "仅有草稿");
        draft.project = project.id;
        articles.save(draft, false, null, null);
        assertThat(projectMapper.publishedCount(project.id)).isOne();
        assertThat(projects.previewRecords(project.id)).extracting(record -> record.title()).containsExactly("发布稿");
        assertThatThrownBy(() -> projects.detail(project.id)).isInstanceOf(ContentException.class);

        project.hidden = false;
        assertThatThrownBy(() -> portfolio.saveProject(project, false, created.revision(), 0))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.CONFLICT));
    }

    @Test
    void deletingHiddenProjectNeverPublishesTheDetachedArticleOrDraft() {
        var project = new Project();
        project.id = "invisible";
        project.name = "不公开";
        project.hidden = true;
        var added = portfolio.saveProject(project, false, portfolio.view().revision(), null);
        var note = post("record", "隐藏记录");
        note.project = project.id;
        var live = articles.save(note, true, null, project.hidden);
        var edited = articles.save(note, false, live.changedAt(), null);
        portfolio.deleteProject(project.id, added.revision());
        var detached = articles.edit(note.id);
        assertThat(detached.published().withdrawn).isTrue();
        assertThat(detached.published().project).isNull();
        assertThat(detached.draft().project).isNull();
        assertThat(detached.changedAt()).isGreaterThan(edited.changedAt());
        assertThat(articles.published("隐藏记录")).isEmpty();
    }

    @Test
    void projectOrderMustBeCompleteAndUseCurrentRevision() {
        var before = portfolio.view();
        var ids = before.projects().reversed().stream().map(p -> p.id).toList();
        var sorted = portfolio.reorder(ids, before.revision());
        assertThat(portfolio.view().projects()).extracting(p -> p.id).containsExactlyElementsOf(ids);
        assertThat(sorted.featuredId()).isEqualTo(before.featuredId());
        assertThatThrownBy(() -> portfolio.deleteProject(ids.getFirst(), before.revision()))
                .isInstanceOf(ContentException.class);
        assertThatThrownBy(() -> portfolio.reorder(List.of(ids.getFirst(), ids.getFirst(), ids.getLast()), sorted.revision()))
                .isInstanceOfSatisfying(ContentException.class,
                        e -> assertThat(e.reason).isEqualTo(ContentException.Reason.INVALID));
    }
}
