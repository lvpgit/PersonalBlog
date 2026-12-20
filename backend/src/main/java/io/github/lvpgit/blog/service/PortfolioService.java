package io.github.lvpgit.blog.service;

import java.util.HashSet;
import java.util.List;

import io.github.lvpgit.blog.dto.ArticleLink;
import io.github.lvpgit.blog.dto.PortfolioView;
import io.github.lvpgit.blog.dto.ProjectDetail;
import io.github.lvpgit.blog.dto.Samples;
import io.github.lvpgit.blog.entity.Profile;
import io.github.lvpgit.blog.entity.Project;
import io.github.lvpgit.blog.entity.SiteSetting;
import io.github.lvpgit.blog.exception.ContentException;
import io.github.lvpgit.blog.mapper.ArticleMapper;
import io.github.lvpgit.blog.mapper.ProfileMapper;
import io.github.lvpgit.blog.mapper.ProjectMapper;
import io.github.lvpgit.blog.mapper.SeriesMapper;
import io.github.lvpgit.blog.mapper.SiteSettingMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.exception.ContentException.Reason.CONFLICT;
import static io.github.lvpgit.blog.exception.ContentException.Reason.INVALID;
import static io.github.lvpgit.blog.exception.ContentException.Reason.NOT_FOUND;

@Service
public class PortfolioService {
    private final SiteSettingMapper settings;
    private final ProfileMapper profiles;
    private final MediaService media;
    private final ProjectMapper projects;
    private final ArticleMapper articles;
    private final SeriesMapper series;
    private final Profile sampleProfile;
    private final StatsService stats;

    public PortfolioService(SiteSettingMapper settings, ProfileMapper profiles, MediaService media,
                            ProjectMapper projects, ArticleMapper articles, SeriesMapper series, Samples samples,
                            StatsService stats) {
        this.settings = settings;
        this.profiles = profiles;
        this.media = media;
        this.projects = projects;
        this.articles = articles;
        this.series = series;
        this.sampleProfile = samples.profile();
        this.stats = stats;
    }

    @Transactional(readOnly = true)
    public PortfolioView view() {
        return assemble(settings.selectById(1), false);
    }

    @Transactional(readOnly = true)
    public ProjectDetail project(String id) {
        var project = projects.selectById(id);
        if (project == null || project.hidden) throw new ContentException(NOT_FOUND, "项目不存在。");
        return new ProjectDetail(project, articles.projectRecords(id));
    }

    public List<ArticleLink> previewRecords(String id) {
        return articles.projectRecords(id);
    }

    @Transactional(readOnly = true)
    public PortfolioView manage() {
        return assemble(settings.selectById(1), true);
    }

    @Transactional
    public PortfolioView saveProfile(Profile profile, long revision) {
        var site = nextRevision(revision);
        media.checkFiles(profile.avatar, profile.resume);
        profiles.insertOrUpdate(profile);
        profiles.clearExperiences();
        for (int i = 0; i < profile.experiences.size(); i++) {
            profiles.addExperience(i, profile.experiences.get(i));
        }
        return assemble(site, true);
    }

    @Transactional
    public PortfolioView saveSite(SiteSetting site, String featuredId, long revision) {
        var current = nextRevision(revision);
        if (featuredId != null) {
            var project = projects.selectById(featuredId);
            if (project == null || project.hidden) throw new ContentException(INVALID, "请选择公开项目。");
        }
        media.checkFiles(site.logo);
        site.revision = current.revision;
        site.featuredId = featuredId != null ? featuredId : current.featuredId;
        settings.updateById(site);
        return assemble(site, true);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PortfolioView saveProject(Project project, boolean featured, long revision, Integer publishedCount) {
        var site = nextRevision(revision);
        media.checkFiles(project.cover, project.diagram);
        project.name = project.name.strip();
        if (projects.nameTaken(project)) {
            throw new ContentException(CONFLICT, "已有同名项目，请换个名称或选择已有项目。");
        }
        var original = projects.selectById(project.id);
        if (project.hidden == null) project.hidden = original == null || original.hidden;
        if (original == null) {
            project.position = site.revision;
            projects.insert(project);
        } else {
            project.position = original.position;
            projects.updateById(project);
            // 项目行加锁后再核对篇数，计入其他窗口刚提交的发布稿。
            if (!project.hidden.equals(original.hidden) && publishedCount != null) {
                int actual = articles.publishedCount(project.id);
                if (publishedCount != actual) {
                    throw new ContentException(CONFLICT, "已发布文章数量从 " + publishedCount + " 篇变为 " + actual + " 篇。请核对后重试。");
                }
            }
        }
        if (project.leadArticleId != null && !project.leadArticleId.isEmpty()
                && !articles.hasRecord(project.id, project.leadArticleId)) {
            throw new ContentException(INVALID, "代表文章须为本项目已发布且未撤回的文章，请重新选择。");
        }
        if (project.hidden) {
            replaceFeatured(site, project.id);
        } else if (featured || site.featuredId == null) {
            site.featuredId = project.id;
            settings.updateById(site);
        }
        return assemble(site, true);
    }

    @Transactional
    public PortfolioView reorder(List<String> ids, long revision) {
        var site = nextRevision(revision);
        var current = projects.byPosition(true);
        var requested = new HashSet<>(ids);
        if (ids.size() != current.size() || !current.stream().allMatch(p -> requested.contains(p.id))) {
            throw new ContentException(INVALID, "项目顺序应包含每个项目且仅出现一次。");
        }
        for (int i = 0; i < ids.size(); i++) {
            projects.setPosition(ids.get(i), -i);
        }
        return assemble(site, true);
    }

    @Transactional
    public PortfolioView deleteProject(String id, long revision) {
        var site = nextRevision(revision);
        var project = projects.selectById(id);
        if (project == null) throw new ContentException(NOT_FOUND, "项目不存在。");
        replaceFeatured(site, project.id);
        // 隐藏项目删除后，原有记录保留为已撤回，避免解绑使其意外公开。
        articles.detachProject(project.id, project.hidden);
        projects.deleteById(project.id);
        return assemble(site, true);
    }

    private void replaceFeatured(SiteSetting site, String removedId) {
        if (!removedId.equals(site.featuredId)) return;
        site.featuredId = projects.byPosition(false).stream()
                .map(p -> p.id).filter(id -> !removedId.equals(id)).findFirst().orElse(null);
        settings.updateById(site);
    }

    private PortfolioView assemble(SiteSetting site, boolean includeHidden) {
        var profile = profiles.selectById(1);
        if (profile != null) profile.experiences = profiles.experiences();
        return new PortfolioView(site.revision, site, profile, projects.byPosition(includeHidden),
                site.featuredId, stats.enabled(), series.published(), profile == null ? sampleProfile : null);
    }

    private SiteSetting nextRevision(long version) {
        if (!settings.advanceRevision(version)) {
            throw new ContentException(CONFLICT, "资料已在其他页面更新，请保留输入并刷新。");
        }
        return settings.selectById(1);
    }
}
