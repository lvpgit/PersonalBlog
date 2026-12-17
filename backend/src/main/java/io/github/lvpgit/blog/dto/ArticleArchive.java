package io.github.lvpgit.blog.dto;

import java.util.List;

public record ArticleArchive(List<YearCount> years, int year, List<ArticleLink> items) {
    public record YearCount(int year, long total) {}
}
