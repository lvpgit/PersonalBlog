package io.github.lvpgit.blog.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import io.github.lvpgit.blog.dto.ArticleEntry;
import io.github.lvpgit.blog.entity.Article;
import io.github.lvpgit.blog.exception.ContentException;
import io.github.lvpgit.blog.mapper.ArticleMapper;
import io.github.lvpgit.blog.mapper.ProjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.exception.ContentException.Reason.*;
import static java.util.stream.Collectors.*;

@Service
public class ArticleService {
    private final ArticleMapper articles;
    private final ProjectMapper projects;

    public ArticleService(ArticleMapper articles, ProjectMapper projects) {
        this.articles = articles;
        this.projects = projects;
    }

    public List<Article> published(String query) {
        return articles.publishedSummaries(query);
    }

    public Article detail(String id) {
        var article = articles.published(id);
        if (article == null) throw new ContentException(NOT_FOUND, "文章未发布或不存在。");
        return article;
    }

    public Map<String, ArticleEntry> list() {
        return articles.allSummaries().stream()
                .collect(groupingBy(post -> post.id, collectingAndThen(toList(), ArticleEntry::from)));
    }

    public ArticleEntry edit(String id) {
        var versions = articles.versions(id, false);
        if (versions.isEmpty()) throw new ContentException(NOT_FOUND, "文章不存在。");
        return ArticleEntry.from(versions);
    }

    @Transactional
    public ArticleEntry save(Article post, boolean publish, Long version) {
        if (publish && post.body.isBlank()) {
            throw new ContentException(INVALID, "写些正文后再发布，或者先保存为草稿。");
        }
        if (post.project != null && projects.selectById(post.project) == null) {
            throw new ContentException(INVALID, "请选择已有的项目。");
        }
        var entry = ArticleEntry.from(articles.versions(post.id, true));
        if (!Objects.equals(version, entry.changedAt())) {
            throw new ContentException(CONFLICT, "另一页面已修改这篇文章，请复制当前内容后刷新。");
        }
        var published = entry.published();
        var draft = entry.draft();
        post.title = post.title.strip();
        post.draft = !publish;
        post.changedAt = Math.max(System.currentTimeMillis(), version == null ? 0 : version + 1);
        post.date = published == null ? LocalDate.now(ZoneId.of("Asia/Shanghai")) : published.date;

        // 另存草稿保留公开版本。发布时在同一事务中替换公开版本并移除草稿。
        var previous = publish ? published : draft;
        post.rowId = previous == null ? null : previous.rowId;
        if (post.rowId == null) articles.insert(post);
        else articles.updateById(post);
        if (publish && draft != null) articles.deleteById(draft.rowId);
        return publish ? new ArticleEntry(post, null, post.changedAt) : new ArticleEntry(published, post, post.changedAt);
    }
}
