package io.github.lvpgit.blog.module.article.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.module.article.entity.Article;

public record ArticleDetail(@JsonUnwrapped Article article, ArticleLink previous, ArticleLink next,
                            ArticleLink projectLead, SeriesDetail.Position series) {}
