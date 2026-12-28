package io.github.lvpgit.blog.module.media.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonIgnore;

public record LibraryImage(String url, String name, long bytes, long uploadedAt, List<Usage> usages,
                           long version, Long trashedAt) {
    public record Usage(@JsonIgnore String url, String kind, String target, String title, boolean visible,
                        long revisionId, long version, boolean trashed) {}
}
