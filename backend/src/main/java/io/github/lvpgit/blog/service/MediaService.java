package io.github.lvpgit.blog.service;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLConnection;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import io.github.lvpgit.blog.exception.ContentException;
import io.github.lvpgit.blog.mapper.ArticleMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import static io.github.lvpgit.blog.exception.ContentException.Reason.INVALID;
import static io.github.lvpgit.blog.exception.ContentException.Reason.NOT_FOUND;

@Service
public class MediaService {
    private static final String PREFIX = "/api/media/";
    private final Path uploads;
    private final ArticleMapper articles;

    public MediaService(@Value("${blog.uploads}") Path uploads, ArticleMapper articles) {
        this.uploads = uploads;
        this.articles = articles;
    }

    public String upload(InputStream source) throws IOException {
        try (var input = new BufferedInputStream(source)) {
            String extension = switch (URLConnection.guessContentTypeFromStream(input)) {
                case "image/jpeg" -> ".jpg";
                case "image/png" -> ".png";
                case "image/gif" -> ".gif";
                case null, default -> throw new ContentException(INVALID, "请选择 JPG、PNG 或 GIF 图片。");
            };
            String name = UUID.randomUUID() + extension;
            Files.createDirectories(uploads);
            Files.copy(input, uploads.resolve(name));
            return PREFIX + name;
        }
    }

    public Path read(String name, boolean author) {
        var file = uploads.resolve(name);
        if (!Files.exists(file) || (!author && !articles.referencesPublishedImage(PREFIX + name))) {
            throw new ContentException(NOT_FOUND, "图片不可用。");
        }
        return file;
    }
}
