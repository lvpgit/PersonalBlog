package io.github.lvpgit.blog.module.project.controller;

import java.util.List;

import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.module.project.dto.ProjectDetail;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ProjectController {
    private final ProjectService projects;

    ProjectController(ProjectService projects) {
        this.projects = projects;
    }

    @GetMapping("/api/projects/{id}")
    ProjectDetail project(@PathVariable String id) {
        return projects.detail(id);
    }

    @GetMapping("/api/admin/projects/counts")
    List<ProjectDetail.Counts> recordCounts() {
        return projects.recordCounts();
    }

    @GetMapping("/api/admin/projects/{id}/records")
    List<ArticleLink> previewRecords(@PathVariable String id) {
        return projects.previewRecords(id);
    }
}
