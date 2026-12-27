package io.github.lvpgit.blog.module.article.dto;

import java.util.List;

public record StudioPage(List<ArticleEntry> items, long total, int page, int pageSize,
                         Counts counts, List<String> tags) {
    public record Counts(long all, long draft, long published, long withdrawn,
                         long visible, long featured, long pinned, long trash, long scheduled) {
        public long total(String status) {
            return switch (status) {
                case "draft" -> draft;
                case "published" -> published;
                case "withdrawn" -> withdrawn;
                case "trash" -> trash;
                case "scheduled" -> scheduled;
                default -> all;
            };
        }
    }

    public record Filter(String status, String project, String series, String tag, String q, String sort) {
        public Filter(String status, String project, String series, String tag, String q) {
            this(status, project, series, tag, q, "changed");
        }

        public boolean filtered() {
            return !project.isEmpty() || !series.isEmpty() || !tag.isEmpty() || !q.isEmpty();
        }
    }
}
