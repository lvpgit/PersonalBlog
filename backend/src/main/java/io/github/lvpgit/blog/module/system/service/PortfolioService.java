package io.github.lvpgit.blog.module.system.service;

import java.util.List;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.service.ArticleService;
import io.github.lvpgit.blog.module.article.service.SeriesService;
import io.github.lvpgit.blog.module.media.service.MediaService;
import io.github.lvpgit.blog.module.project.entity.Project;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import io.github.lvpgit.blog.module.statistics.service.StatsService;
import io.github.lvpgit.blog.module.system.dto.PortfolioView;
import io.github.lvpgit.blog.module.system.dto.RssFeed;
import io.github.lvpgit.blog.module.system.dto.Samples;
import io.github.lvpgit.blog.module.system.entity.Profile;
import io.github.lvpgit.blog.module.system.entity.SiteSetting;
import io.github.lvpgit.blog.module.system.mapper.ProfileMapper;
import io.github.lvpgit.blog.module.system.mapper.SiteSettingMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.CONFLICT;
import static io.github.lvpgit.blog.common.exception.ContentException.Reason.INVALID;
import static io.github.lvpgit.blog.common.exception.ContentException.Reason.NOT_FOUND;

@Service
public class PortfolioService {
    private final SiteSettingMapper settings;
    private final ProfileMapper profiles;
    private final MediaService media;
    private final ProjectService projects;
    private final ArticleService articles;
    private final SeriesService series;
    private final Profile sampleProfile;
    private final StatsService stats;

    public PortfolioService(SiteSettingMapper settings, ProfileMapper profiles, MediaService media,
                            ProjectService projects, ArticleService articles, SeriesService series, Samples samples,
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
    public RssFeed rss() {
        return new RssFeed(settings.selectById(1), articles.subscriptions());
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
        if (featuredId != null && !projects.isPublic(featuredId)) {
            throw new ContentException(INVALID, "请选择公开项目。");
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
        projects.save(project, site.revision, publishedCount);
        if (project.hidden) {
            articles.cancelProjectSchedules(project.id);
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
        projects.reorder(ids);
        return assemble(site, true);
    }

    @Transactional
    public PortfolioView deleteProject(String id, long revision) {
        var site = nextRevision(revision);
        var hidden = projects.lockVisibility(id);
        if (hidden == null) throw new ContentException(NOT_FOUND, "项目不存在。");
        replaceFeatured(site, id);
        // 隐藏项目删除后，原有记录保留为已撤回，避免解绑使其意外公开。
        articles.detachProject(id, hidden);
        projects.delete(id);
        return assemble(site, true);
    }

    private void replaceFeatured(SiteSetting site, String removedId) {
        if (!removedId.equals(site.featuredId)) return;
        site.featuredId = projects.list(false).stream()
                .map(p -> p.id).filter(id -> !removedId.equals(id)).findFirst().orElse(null);
        settings.updateById(site);
    }

    private PortfolioView assemble(SiteSetting site, boolean includeHidden) {
        var profile = profiles.selectById(1);
        if (profile != null) profile.experiences = profiles.experiences();
        return new PortfolioView(site.revision, site, profile, projects.list(includeHidden),
                site.featuredId, stats.enabled(), series.published(), profile == null ? sampleProfile : null);
    }

    private SiteSetting nextRevision(long version) {
        if (!settings.advanceRevision(version)) {
            throw new ContentException(CONFLICT, "资料已在其他页面更新，请保留输入并刷新。");
        }
        return settings.selectById(1);
    }
}
