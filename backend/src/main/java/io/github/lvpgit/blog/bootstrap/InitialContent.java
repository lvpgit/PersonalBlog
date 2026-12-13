package io.github.lvpgit.blog.bootstrap;

import java.util.List;

import io.github.lvpgit.blog.entity.Article;
import io.github.lvpgit.blog.entity.Portfolio;
import io.github.lvpgit.blog.entity.Project;
import io.github.lvpgit.blog.mapper.ArticleMapper;
import io.github.lvpgit.blog.mapper.PortfolioMapper;
import io.github.lvpgit.blog.mapper.ProjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Component
class InitialContent implements ApplicationRunner {
    record Samples(List<Project> projects, String featuredId, List<Article> articles) {}

    private final PortfolioMapper portfolios;
    private final ProjectMapper projects;
    private final ArticleMapper articles;
    private final ObjectMapper json;
    private final boolean seed;

    InitialContent(PortfolioMapper portfolios, ProjectMapper projects, ArticleMapper articles,
                   ObjectMapper json, @Value("${blog.seed-samples}") boolean seed) {
        this.portfolios = portfolios;
        this.projects = projects;
        this.articles = articles;
        this.json = json;
        this.seed = seed;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void run(ApplicationArguments args) throws Exception {
        if (portfolios.selectById(1) != null) return;
        var portfolio = new Portfolio();
        if (seed) {
            var samples = json.readValue(new ClassPathResource("samples.json").getInputStream(), Samples.class);
            portfolio.featuredId = samples.featuredId();
            long position = 0;
            for (var project : samples.projects()) {
                project.position = position--;
                projects.insert(project);
            }
            for (var post : samples.articles()) {
                post.changedAt = post.date.toEpochDay() * 86_400_000L;
                articles.insert(post);
            }
        }
        portfolios.insert(portfolio);
    }
}
