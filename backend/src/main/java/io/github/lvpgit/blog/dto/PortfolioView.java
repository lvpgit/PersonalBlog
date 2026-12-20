package io.github.lvpgit.blog.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.lvpgit.blog.entity.Profile;
import io.github.lvpgit.blog.entity.SiteSetting;
import io.github.lvpgit.blog.entity.Project;

public record PortfolioView(long revision, SiteSetting site, Profile profile, List<Project> projects, String featuredId,
                            boolean statsEnabled, List<SeriesDetail.Summary> series,
                            @JsonInclude(JsonInclude.Include.NON_NULL) Profile sampleProfile) {}
