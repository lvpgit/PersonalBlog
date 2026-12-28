package io.github.lvpgit.blog.module.project.service;

import java.util.HashSet;
import java.util.List;

import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.media.service.MediaService;
import io.github.lvpgit.blog.module.project.dto.ProjectDetail;
import io.github.lvpgit.blog.module.project.entity.Project;
import io.github.lvpgit.blog.module.project.mapper.ProjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.*;

@Service
public class ProjectService {
    private final ProjectMapper projects;
    private final MediaService media;

    public ProjectService(ProjectMapper projects, MediaService media) {
        this.projects = projects;
        this.media = media;
    }

    public List<Project> list(boolean includeHidden) {
        return projects.byPosition(includeHidden);
    }

    public List<String> publicIds() {
        return projects.publicIds();
    }

    public boolean isPublic(String id) {
        var project = projects.selectById(id);
        return project != null && !project.hidden;
    }

    @Transactional(readOnly = true)
    public ProjectDetail detail(String id) {
        var project = projects.selectById(id);
        if (project == null || project.hidden) throw new ContentException(NOT_FOUND, "项目不存在。");
        return new ProjectDetail(project, projects.projectRecords(id));
    }

    public List<ProjectDetail.Counts> recordCounts() {
        return projects.recordCounts();
    }

    public List<ArticleLink> previewRecords(String id) {
        return projects.projectRecords(id);
    }

    public Boolean lockVisibility(String id) {
        return projects.lockVisibility(id);
    }

    public void lockArticleProjects(String id) {
        projects.lockPublication(id, null);
    }

    public Boolean preparePublication(String id, String target) {
        Boolean hidden = null;
        for (var project : projects.lockPublication(id, target)) {
            if (project.id().equals(target)) hidden = project.hidden();
            else if (id.equals(project.leadArticleId())) projects.clearLead(project.id(), id);
        }
        return hidden;
    }

    public void save(Project project, long position, Integer publishedCount) {
        project.name = project.name.strip();
        if (projects.nameTaken(project)) {
            throw new ContentException(CONFLICT, "已有同名项目，请换个名称或选择已有项目。");
        }
        var original = projects.selectById(project.id);
        if (project.hidden == null) project.hidden = original == null || original.hidden;
        if (original == null) {
            project.position = position;
            projects.insert(project);
        } else {
            project.position = original.position;
            projects.updateById(project);
            // 项目行加锁后再核对篇数，计入其他窗口刚提交的发布稿。
            if (!project.hidden.equals(original.hidden) && publishedCount != null) {
                int actual = projects.publishedCount(project.id);
                if (publishedCount != actual) {
                    throw new ContentException(CONFLICT, "已发布文章数量从 " + publishedCount + " 篇变为 " + actual + " 篇。请核对后重试。");
                }
            }
        }
        // 先锁项目、再锁配图，与文章保存的顺序一致。
        media.checkFiles(project.cover, project.diagram);
        if (project.leadArticleId != null && !project.leadArticleId.isEmpty()
                && !projects.hasRecord(project.id, project.leadArticleId)) {
            throw new ContentException(INVALID, "代表文章须为本项目已发布且未撤回的文章，请重新选择。");
        }
    }

    public void reorder(List<String> ids) {
        var current = projects.byPosition(true);
        var requested = new HashSet<>(ids);
        if (ids.size() != current.size() || !current.stream().allMatch(p -> requested.contains(p.id))) {
            throw new ContentException(INVALID, "项目顺序应包含每个项目且仅出现一次。");
        }
        for (int i = 0; i < ids.size(); i++) {
            projects.setPosition(ids.get(i), -i);
        }
    }

    public void delete(String id) {
        projects.deleteById(id);
    }
}
