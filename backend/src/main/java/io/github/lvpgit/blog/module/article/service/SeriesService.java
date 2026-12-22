package io.github.lvpgit.blog.module.article.service;

import java.util.HashSet;
import java.util.List;
import java.util.UUID;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.SeriesDetail;
import io.github.lvpgit.blog.module.article.dto.SeriesDetail.Navigation;
import io.github.lvpgit.blog.module.article.dto.SeriesDetail.Position;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.entity.Series;
import io.github.lvpgit.blog.module.article.mapper.SeriesMapper;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.*;

@Service
public class SeriesService {
    private final SeriesMapper series;

    public SeriesService(SeriesMapper series) {
        this.series = series;
    }

    public List<Series> list() {
        return series.list();
    }

    public List<SeriesDetail.Counts> counts() {
        return series.counts();
    }

    public List<SeriesDetail.ManagedChapter> managedChapters(String id) {
        return series.managedChapters(id);
    }

    public SeriesDetail.Candidates candidates(String query, int page) {
        int size = 20;
        var items = series.candidates(query, size + 1, (long) (page - 1) * size);
        boolean more = items.size() > size;
        return new SeriesDetail.Candidates(more ? items.subList(0, size) : items, more);
    }

    public List<SeriesDetail.Summary> published() {
        return series.published();
    }

    List<String> publicIds() {
        return series.published().stream().map(SeriesDetail.Summary::id).toList();
    }

    boolean lock(String id) {
        return series.lock(id) != null;
    }

    int position(String id, Article published) {
        if (published != null && id.equals(published.seriesId)) return published.seriesPosition;
        return series.nextPosition(id);
    }

    @Transactional(readOnly = true)
    public SeriesDetail detail(String id) {
        var chapters = series.chapters(id);
        if (chapters.isEmpty()) throw new ContentException(NOT_FOUND, "专栏尚未公开或不存在。");
        var item = series.find(id);
        return new SeriesDetail(item.id(), item.name(), item.summary(), chapters);
    }

    @Transactional(readOnly = true)
    public Navigation navigation(String id, String article) {
        var item = series.find(id);
        if (item == null) throw new ContentException(NOT_FOUND, "专栏不存在。");
        var links = series.links(id, article);
        int index = 0;
        while (index < links.size() && !links.get(index).id().equals(article)) index++;
        // 预览新文章或转入的文章时，按发布规则追加在末尾。
        var position = new Position(item.name(), index + 1, Math.max(links.size(), index + 1));
        return new Navigation(position, index == 0 ? null : links.get(index - 1),
                index + 1 < links.size() ? links.get(index + 1) : null);
    }

    @Transactional
    public Series save(String id, String name, String summary, long revision) {
        var item = new Series(id == null ? UUID.randomUUID().toString() : id, name.strip(), summary.strip(), revision);
        try {
            if (id == null) series.insert(item);
            else if (series.update(item) == 0) throw conflict();
        } catch (DuplicateKeyException e) {
            throw new ContentException(CONFLICT, "已有同名专栏，请换个名称。");
        }
        return series.find(item.id());
    }

    @Transactional
    public void arrange(String id, List<String> before, List<String> ids) {
        var requested = new HashSet<>(ids);
        if (requested.size() != ids.size()) throw new ContentException(INVALID, "目录中不能重复收录同一篇文章。");
        if (series.lock(id) == null || !series.lockChapters(id).equals(before)) throw conflict();
        var original = new HashSet<>(before);
        for (String article : before) {
            if (!requested.contains(article)) assign(article, id, null, 0);
        }
        for (int i = 0; i < ids.size(); i++) {
            String article = ids.get(i);
            if (original.contains(article)) series.move(article, i + 1);
            else assign(article, null, id, i + 1);
        }
    }

    private void assign(String article, String source, String target, int position) {
        long now = System.currentTimeMillis();
        if (series.assign(article, false, source, target, position, now) == 0) throw conflict();
        // 草稿若已单独选择其他专栏，保留这份未发布的选择。
        series.assign(article, true, source, target, 0, now);
    }

    @Transactional
    public void delete(String id, long revision) {
        if (series.lock(id) == null) throw conflict();
        series.detach(id, System.currentTimeMillis());
        if (series.delete(id, revision) == 0) throw conflict();
    }

    private ContentException conflict() {
        return new ContentException(CONFLICT, "专栏或文章归属已变化，请刷新后重新操作。");
    }
}
