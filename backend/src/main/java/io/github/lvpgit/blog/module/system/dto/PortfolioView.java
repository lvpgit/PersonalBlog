package io.github.lvpgit.blog.module.system.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.lvpgit.blog.module.article.dto.SeriesDetail;
import io.github.lvpgit.blog.module.project.entity.Project;
import io.github.lvpgit.blog.module.system.entity.Profile;
import io.github.lvpgit.blog.module.system.entity.SiteSetting;

public record PortfolioView(long revision, SiteSetting site, Profile profile, List<Project> projects, String featuredId,
                            boolean statsEnabled, List<SeriesDetail.Summary> series,
                            @JsonInclude(JsonInclude.Include.NON_NULL) Profile sampleProfile) {}
