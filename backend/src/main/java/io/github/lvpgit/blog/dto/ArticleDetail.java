package io.github.lvpgit.blog.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import io.github.lvpgit.blog.entity.Article;

public record ArticleDetail(@JsonUnwrapped Article article, ArticleLink previous, ArticleLink next,
                            ArticleLink projectLead, SeriesDetail.Position series) {}
