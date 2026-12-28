package io.github.lvpgit.blog.bootstrap;

import java.io.IOException;
import java.util.List;

import io.github.lvpgit.blog.module.article.mapper.ArticleMapper;
import io.github.lvpgit.blog.module.article.mapper.ArticleRevisionMapper;
import io.github.lvpgit.blog.module.auth.service.AdminService;
import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.project.mapper.ProjectMapper;
import io.github.lvpgit.blog.module.system.dto.Samples;
import io.github.lvpgit.blog.module.system.entity.SiteSetting;
import io.github.lvpgit.blog.module.system.mapper.SiteSettingMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Component
class InitialContent implements ApplicationRunner {
    private final SiteSettingMapper settings;
    private final ProjectMapper projects;
    private final ArticleMapper articles;
    private final ArticleRevisionMapper revisions;
    private final Samples samples;
    private final AdminService admin;
    private final Environment env;

    InitialContent(SiteSettingMapper settings, ProjectMapper projects, ArticleMapper articles,
                   ArticleRevisionMapper revisions, Samples samples, AdminService admin, Environment env) {
        this.settings = settings;
        this.projects = projects;
        this.articles = articles;
        this.revisions = revisions;
        this.samples = samples;
        this.admin = admin;
        this.env = env;
    }

    @Bean
    static Samples samples(ObjectMapper json, @Value("${blog.seed-samples}") boolean enabled) throws IOException {
        if (!enabled) return new Samples(null, List.of(), null, List.of());
        try (var input = new ClassPathResource("samples.json").getInputStream()) {
            return json.readValue(input, Samples.class);
        }
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        admin.initialize(env.getProperty("blog.admin-name", ""), env.getProperty("blog.admin-password", ""));
        if (settings.selectById(1) != null) return;
        var site = new SiteSetting();
        site.featuredId = samples.featuredId();
        long position = 0;
        for (var project : samples.projects()) {
            project.position = position--;
            projects.insert(project);
        }
        for (var post : samples.articles()) {
            post.changedAt = post.date.toEpochDay() * 86_400_000L;
            articles.insert(post);
            revisions.record(post, ImageLinks.in(post.body));
        }
        settings.insert(site);
    }
}
