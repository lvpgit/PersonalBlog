package io.github.lvpgit.blog.module.article.dto;

import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.media.dto.ImageSize;

public record ArticleDetail(@JsonUnwrapped Article article, ArticleLink previous, ArticleLink next,
                            ArticleLink projectLead, SeriesDetail.Position series,
                            @JsonInclude(JsonInclude.Include.NON_EMPTY) Map<String, ImageSize> imageSizes) {}
