package io.github.lvpgit.blog.service;

import io.github.lvpgit.blog.dto.PortfolioView;
import io.github.lvpgit.blog.entity.Portfolio;
import io.github.lvpgit.blog.entity.Project;
import io.github.lvpgit.blog.exception.ContentException;
import io.github.lvpgit.blog.mapper.PortfolioMapper;
import io.github.lvpgit.blog.mapper.ProjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.exception.ContentException.Reason.CONFLICT;

@Service
public class PortfolioService {
    private final PortfolioMapper portfolios;
    private final ProjectMapper projects;

    public PortfolioService(PortfolioMapper portfolios, ProjectMapper projects) {
        this.portfolios = portfolios;
        this.projects = projects;
    }

    @Transactional(readOnly = true)
    public PortfolioView view() {
        return assemble(portfolios.selectById(1));
    }

    @Transactional
    public PortfolioView saveProfile(Portfolio.Profile profile, long revision) {
        var portfolio = nextRevision(revision);
        portfolio.profile = profile;
        portfolios.updateById(portfolio);
        return assemble(portfolio);
    }

    @Transactional
    public PortfolioView saveProject(Project project, boolean featured, long revision) {
        var portfolio = nextRevision(revision);
        project.name = project.name.strip();
        if (projects.nameTaken(project)) {
            throw new ContentException(CONFLICT, "已有同名项目，请换个名称或选择已有项目。");
        }
        var original = projects.selectById(project.id);
        if (original == null) {
            project.position = portfolio.revision;
            projects.insert(project);
        } else {
            project.position = original.position;
            projects.updateById(project);
        }
        if (featured || portfolio.featuredId == null) {
            portfolio.featuredId = project.id;
            portfolios.updateById(portfolio);
        }
        return assemble(portfolio);
    }

    private PortfolioView assemble(Portfolio portfolio) {
        return new PortfolioView(portfolio.revision, portfolio.profile, projects.byPosition(), portfolio.featuredId);
    }

    private Portfolio nextRevision(long version) {
        if (!portfolios.advanceRevision(version)) {
            throw new ContentException(CONFLICT, "资料已在其他页面更新，请保留输入并刷新。");
        }
        return portfolios.selectById(1);
    }
}
