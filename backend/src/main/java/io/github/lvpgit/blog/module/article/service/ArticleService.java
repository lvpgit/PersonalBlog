package io.github.lvpgit.blog.module.article.service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.TimeUnit;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.ArticleArchive;
import io.github.lvpgit.blog.module.article.dto.ArticleDetail;
import io.github.lvpgit.blog.module.article.dto.ArticleEntry;
import io.github.lvpgit.blog.module.article.dto.ArticlePage;
import io.github.lvpgit.blog.module.article.dto.ArticlePage.TagCount;
import io.github.lvpgit.blog.module.article.dto.FeedItem;
import io.github.lvpgit.blog.module.article.dto.LinkSource;
import io.github.lvpgit.blog.module.article.dto.RevisionSummary;
import io.github.lvpgit.blog.module.article.dto.Sitemap;
import io.github.lvpgit.blog.module.article.dto.StudioPage;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.mapper.ArticleMapper;
import io.github.lvpgit.blog.module.article.mapper.ArticleRevisionMapper;
import io.github.lvpgit.blog.module.article.mapper.StudioArticleMapper;
import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.media.service.MediaService;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.*;
import static java.util.stream.Collectors.*;

@Service
public class ArticleService {
    private static final long DRAFT_INTERVAL = Duration.ofMinutes(5).toMillis();
    private static final long TRASH_RETENTION = Duration.ofDays(30).toMillis();
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

    public enum Action { PIN, UNPIN, FEATURE, UNFEATURE, WITHDRAW, DISCARD_DRAFT, CANCEL_SCHEDULE, DELETE, RESTORE, PURGE }

    private final ArticleMapper articles;
    private final ArticleRevisionMapper revisions;
    private final StudioArticleMapper studio;
    private final ProjectService projects;
    private final SeriesService series;
    private final MediaService media;

    public ArticleService(ArticleMapper articles, ArticleRevisionMapper revisions, ProjectService projects,
                          SeriesService series, StudioArticleMapper studio, MediaService media) {
        this.media = media;
        this.studio = studio;
        this.articles = articles;
        this.revisions = revisions;
        this.projects = projects;
        this.series = series;
    }

    public List<Article> published(String query) {
        return articles.publishedSummaries(query);
    }

    @Transactional(readOnly = true)
    public ArticlePage page(int page, String type, String tag, String query) {
        return articles.page(page, type, tag, query);
    }

    public List<TagCount> tagCounts(String type, String query) {
        var counts = new HashMap<String, Long>();
        for (var group : articles.tagGroups(type, query)) {
            group.tags().stream().filter(tag -> tag != null && !tag.isBlank()).distinct()
                    .forEach(tag -> counts.merge(tag, group.total(), Long::sum));
        }
        return counts.entrySet().stream().map(e -> new TagCount(e.getKey(), e.getValue()))
                .sorted(Comparator.comparingLong(TagCount::total).reversed().thenComparing(TagCount::name)).toList();
    }

    public List<Article> recent(boolean featuredFirst) {
        return articles.recent(featuredFirst);
    }

    public List<FeedItem> subscriptions() {
        return articles.subscriptions();
    }

    public void detachProject(String id, boolean hidden) {
        articles.detachProject(id, hidden);
    }

    public void cancelProjectSchedules(String id) {
        articles.cancelProjectSchedules(id, System.currentTimeMillis());
    }

    @Transactional(readOnly = true)
    public Sitemap sitemap() {
        var pages = articles.sitemap();
        return new Sitemap(projects.publicIds(), series.publicIds(), pages, Math.ceilDiv(pages.size(), ArticleMapper.PAGE_SIZE));
    }

    @Transactional(readOnly = true)
    public ArticleArchive archive(Integer year) {
        var years = articles.years();
        if (years.isEmpty()) return new ArticleArchive(years, 0, List.of());
        int selected = years.stream().anyMatch(item -> Objects.equals(item.year(), year))
                ? year : years.getFirst().year();
        var start = LocalDate.of(selected, 1, 1);
        return new ArticleArchive(years, selected, articles.archive(start, start.plusYears(1)));
    }

    public Map<String, Long> projectCounts() {
        return articles.projectCounts().stream()
                .collect(toMap(ArticleMapper.ProjectCount::project, ArticleMapper.ProjectCount::total));
    }

    @Transactional(readOnly = true)
    public ArticleDetail detail(String id) {
        var article = articles.published(id);
        if (article == null) throw new ContentException(NOT_FOUND, "文章未发布或不存在。");
        var sizes = media.imageSizes(article.body);
        var lead = article.project == null ? null : articles.projectLead(article.project);
        if (article.seriesId != null) {
            var nav = series.navigation(article.seriesId, id);
            return new ArticleDetail(article, nav.previous(), nav.next(), lead, nav.series(), sizes);
        }
        return new ArticleDetail(article, articles.neighbor(article, false), articles.neighbor(article, true), lead, null, sizes);
    }

    public List<LinkSource> linkSources(List<String> ids) {
        return studio.linkSources(ids);
    }

    @Transactional(readOnly = true)
    public Map<String, String> checkLinks(List<String> paths) {
        var result = new HashMap<String, String>();
        paths.forEach(path -> result.put(path, "missing"));
        var groups = result.keySet().stream().collect(groupingBy(path -> path.substring(0, path.lastIndexOf('/') + 1)));
        groups.forEach((prefix, links) -> {
            var ids = links.stream().map(path -> path.substring(prefix.length())).toList();
            var targets = switch (prefix) {
                case "/articles/" -> studio.articleLinks(ids);
                case "/projects/" -> studio.projectLinks(ids);
                case "/series/" -> studio.seriesLinks(ids);
                default -> throw new IllegalArgumentException(prefix);
            };
            targets.forEach(target -> result.put(prefix + target.id(), target.state()));
        });
        return result;
    }

    @Transactional(readOnly = true)
    public StudioPage list(int requested, StudioPage.Filter filter) {
        int size = 20;
        var counts = studio.counts();
        long total = filter.filtered() ? studio.count(filter) : counts.total(filter.status());
        int page = (int) Math.min(requested, Math.max(1, Math.ceilDiv(total, size)));
        var tags = studio.tagGroups(filter.status().equals("trash")).stream()
                .flatMap(row -> row.tags.stream()).distinct().sorted().toList();
        var rows = total == 0 ? List.<Article>of() : studio.summaries(filter, size, (long) (page - 1) * size);
        var entries = rows.stream().collect(groupingBy(post -> post.id, LinkedHashMap::new, toList()))
                .values().stream().map(ArticleEntry::from).toList();
        return new StudioPage(entries, total, page, size, counts, tags);
    }

    public ArticleEntry edit(String id) {
        var versions = articles.versions(id, false);
        if (versions.isEmpty()) throw new ContentException(NOT_FOUND, "文章不存在。");
        return ArticleEntry.from(versions);
    }

    public List<RevisionSummary> history(String id) {
        return history(id, false);
    }

    public List<RevisionSummary> history(String id, boolean includeDrafts) {
        return revisions.list(id, includeDrafts);
    }

    public Article revision(String id, long revisionId) {
        var post = revisions.find(id, revisionId);
        if (post == null) throw new ContentException(NOT_FOUND, "找不到该文章版本。");
        return post;
    }

    private ArticleEntry lock(String id, Long version, boolean trash) {
        var rows = articles.versions(id, true);
        if (!rows.isEmpty() && (rows.getFirst().purgeAt != null) != trash) {
            throw new ContentException(CONFLICT, trash ? "文章已不在回收站，请刷新列表。" : "文章已移入回收站，请先恢复。");
        }
        var entry = ArticleEntry.from(rows);
        if (!Objects.equals(version, entry.changedAt())) {
            throw new ContentException(CONFLICT, "另一页面已修改这篇文章，请保留当前内容后刷新。");
        }
        return entry;
    }

    private long nextVersion(Long version) {
        return Math.max(System.currentTimeMillis(), version == null ? 0 : version + 1);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ArticleEntry save(Article post, boolean publish, Long version, Boolean projectHidden) {
        return save(post, publish, version, projectHidden, false);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ArticleEntry save(Article post, boolean publish, Long version, Boolean projectHidden, boolean automatic) {
        post.scheduledAt = null;
        return write(post, publish, prepare(post, publish, version, projectHidden), automatic);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ArticleEntry schedule(Article post, Long version, long scheduledAt) {
        post.scheduledAt = scheduledAt;
        var entry = prepare(post, false, version, null);
        if (scheduledAt <= System.currentTimeMillis() || Instant.ofEpochMilli(scheduledAt).atZone(ZONE).getYear() > 9999) {
            throw new ContentException(INVALID, "请选择有效的未来发布时间。");
        }
        return write(post, false, entry, false);
    }

    private ArticleEntry prepare(Article post, boolean publish, Long version, Boolean projectHidden) {
        if ((publish || post.scheduledAt != null) && post.body.isBlank()) {
            throw new ContentException(INVALID, "写些正文后再发布，或者先保存为草稿。");
        }
        var hidden = publish ? projects.preparePublication(post.id, post.project)
                : post.project == null ? null : projects.lockVisibility(post.project);
        if (post.project != null) {
            if (hidden == null) throw new ContentException(INVALID, "请选择已有的项目。");
            if (post.scheduledAt != null && hidden) {
                throw new ContentException(CONFLICT, "所属项目已隐藏，请先公开项目或更改文章归属再定时发布。");
            }
            if (publish && projectHidden != null && !hidden.equals(projectHidden)) {
                throw new ContentException(CONFLICT, "项目的公开状态已改变，本次未发布。请核对可见范围后再发布。");
            }
        }
        if (post.seriesId != null && !series.lock(post.seriesId)) {
            throw new ContentException(INVALID, "请选择已有的专栏。");
        }
        return lock(post.id, version, false);
    }

    @Transactional
    public ArticleEntry restore(String id, long revisionId, long version, boolean replaceDraft) {
        var old = revision(id, revisionId);
        // 在副本上恢复，避免改写事务内缓存的历史稿。项目、专栏的加锁顺序与发布一致。
        var post = new Article();
        post.id = id;
        post.title = old.title;
        post.summary = old.summary;
        post.body = old.body;
        post.tags = old.tags;
        if (old.project != null && projects.lockVisibility(old.project) != null) post.project = old.project;
        if (old.seriesId != null && series.lock(old.seriesId)) post.seriesId = old.seriesId;
        var entry = lock(id, version, false);
        if (entry.draft() != null && !replaceDraft) {
            throw new ContentException(CONFLICT, "已有未发布的修改，请确认是否替换草稿。");
        }
        return write(post, false, entry, false);
    }

    private boolean keepPrevious(Article previous, Article next) {
        int removed = previous.body.length() - next.body.length();
        if (removed > 0 && (removed >= 80 || removed * 4 >= previous.body.length())) return true;
        Long last = revisions.lastSavedAt(previous.rowId);
        return last == null || previous.changedAt - last >= DRAFT_INTERVAL;
    }

    private ArticleEntry write(Article post, boolean publish, ArticleEntry entry, boolean automatic) {
        var published = entry.published();
        var draft = entry.draft();
        post.title = post.title.strip();
        if (!publish && draft != null) {
            if (draft.title.equals(post.title) && draft.body.equals(post.body) && draft.summary.equals(post.summary)
                    && draft.tags.equals(post.tags) && Objects.equals(draft.project, post.project)
                    && Objects.equals(draft.seriesId, post.seriesId)) {
                // 保存相同内容保留原预约。仅改期不新增草稿历史。
                if (post.scheduledAt == null || post.scheduledAt.equals(draft.scheduledAt)) return entry;
                return changeSchedule(entry, post.scheduledAt);
            }
            if (!automatic || keepPrevious(draft, post)) revisions.archiveDraft(draft.rowId);
        }
        var links = ImageLinks.in(post.body);
        media.checkImages(links);
        post.draft = !publish;
        post.withdrawn = false;
        post.pinned = publish && published != null && published.pinned;
        post.featured = publish && published != null && published.featured;
        post.seriesPosition = publish && post.seriesId != null ? series.position(post.seriesId, published) : 0;
        post.changedAt = nextVersion(entry.changedAt());
        post.date = published == null ? LocalDate.now(ZONE) : published.date;

        // 另存草稿保留公开版本。发布时在同一事务中替换公开版本并移除草稿。
        var previous = publish ? published : draft;
        post.rowId = previous == null ? null : previous.rowId;
        if (post.rowId == null) articles.insert(post);
        else articles.updateById(post);
        revisions.record(post, links);
        if (publish && draft != null) articles.deleteById(draft.rowId);
        return publish ? new ArticleEntry(post, null, post.changedAt) : new ArticleEntry(published, post, post.changedAt);
    }

    private ArticleEntry changeSchedule(ArticleEntry entry, Long time) {
        var draft = entry.draft();
        draft.scheduledAt = time;
        draft.changedAt = nextVersion(entry.changedAt());
        articles.setSchedule(draft.rowId, time, draft.changedAt);
        return new ArticleEntry(entry.published(), draft, draft.changedAt);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void manage(String id, Action action, long version) {
        if (action == Action.WITHDRAW || action == Action.DELETE) projects.preparePublication(id, null);
        else projects.lockArticleProjects(id);
        var entry = lock(id, version, action == Action.RESTORE || action == Action.PURGE);
        boolean scheduled = entry.draft() != null && entry.draft().scheduledAt != null;
        if (action == Action.CANCEL_SCHEDULE) {
            if (!scheduled) throw new ContentException(CONFLICT, "当前文章没有待发布的预约。");
            changeSchedule(entry, null);
            return;
        }
        if (action == Action.PURGE) {
            articles.purge(id);
            return;
        }
        if (action == Action.DELETE || action == Action.RESTORE) {
            long now = nextVersion(version);
            articles.setTrashDeadline(id, action == Action.DELETE ? now + TRASH_RETENTION : null, now);
            return;
        }

        var post = entry.published();
        if (post == null) throw new ContentException(INVALID, "这篇文章还没有发布版本。");
        switch (action) {
            case PIN, UNPIN -> post.pinned = action == Action.PIN;
            case FEATURE, UNFEATURE -> post.featured = action == Action.FEATURE;
            case WITHDRAW -> {
                post.withdrawn = true;
                if (scheduled) changeSchedule(entry, null);
            }
            case DISCARD_DRAFT -> {
                if (entry.draft() == null) throw new ContentException(INVALID, "没有未发布的修改。");
                articles.deleteById(entry.draft().rowId);
            }
        }
        post.changedAt = nextVersion(version);
        articles.updateById(post);
    }

    @Scheduled(fixedDelay = 1, timeUnit = TimeUnit.HOURS)
    public void purgeExpired() {
        articles.purgeExpired(System.currentTimeMillis());
    }
}
