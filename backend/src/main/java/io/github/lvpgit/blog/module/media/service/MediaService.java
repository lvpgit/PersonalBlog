package io.github.lvpgit.blog.module.media.service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.media.dto.ImageCache;
import io.github.lvpgit.blog.module.media.dto.ImageSize;
import io.github.lvpgit.blog.module.media.mapper.ImageMapper;
import org.apache.pdfbox.Loader;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.util.ConcurrentLruCache;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.*;
import static io.github.lvpgit.blog.module.media.ImageLinks.PREFIX;

@Service
public class MediaService {
    private final ImageMapper images;
    private final Path uploads;
    private final ConcurrentLruCache<Path, Optional<ImageSize>> sizes = new ConcurrentLruCache<>(1024, ImageVariants::size);

    public MediaService(@Value("${blog.uploads}") Path uploads, ImageMapper images) {
        this.uploads = uploads;
        this.images = images;
    }

    // 和移入回收站共用同一行锁，直到文章或资料的引用事务提交。
    public void checkImages(List<String> links) {
        var urls = links.stream().filter(ImageLinks::isUpload).distinct().toList();
        if (urls.isEmpty()) return;
        var locked = images.lock(urls);
        if (locked.size() != urls.size()) throw new ContentException(INVALID, "图片不存在，请重新上传。");
        if (locked.stream().anyMatch(image -> image.trashedAt() != null)) {
            throw new ContentException(CONFLICT, "图片已移入回收站，请先恢复或替换图片。");
        }
    }

    // 已公开文章的排版只需要宽高。复用不可变原图的尺寸，访问权限仍由 read 逐次核对。
    public Map<String, ImageSize> imageSizes(String body) {
        if (!body.contains(PREFIX)) return Map.of();
        var result = new HashMap<String, ImageSize>();
        for (String url : ImageLinks.in(body)) {
            if (!ImageLinks.isUpload(url)) continue;
            sizes.get(uploads.resolve(url.substring(PREFIX.length()))).ifPresent(size -> result.put(url, size));
        }
        return result;
    }

    public ImageCache cache(boolean clear) throws IOException {
        return ImageVariants.cache(uploads, clear);
    }

    public Resource thumbnail(String name) throws IOException {
        return new ByteArrayResource(ImageVariants.thumbnail(read(name, true)));
    }

    public Resource read(String name, boolean author, Integer width) throws IOException {
        Path original = read(name, author);
        if (width != null && !name.endsWith(".pdf")) {
            byte[] bytes = ImageVariants.resize(original, width);
            if (bytes.length > 0) return new ByteArrayResource(bytes);
        }
        return new FileSystemResource(original);
    }

    public String uploadResume(byte[] bytes) throws IOException {
        try (var pdf = Loader.loadPDF(bytes)) {
            if (pdf.getNumberOfPages() == 0) throw new ContentException(INVALID, "PDF 简历至少需要一页。");
        } catch (IOException error) {
            throw new ContentException(INVALID, "请选择无需密码即可打开的 PDF 简历。");
        }
        String name = UUID.randomUUID() + ".pdf";
        Files.createDirectories(uploads);
        Files.write(uploads.resolve(name), bytes, StandardOpenOption.CREATE_NEW);
        return PREFIX + name;
    }

    public void checkFiles(String... urls) {
        checkImages(Arrays.asList(urls));
        for (String url : urls) {
            if (!url.isEmpty() && !Files.isRegularFile(uploads.resolve(url.substring(PREFIX.length())), LinkOption.NOFOLLOW_LINKS)) {
                throw new ContentException(INVALID, "文件不存在，请重新上传。");
            }
        }
    }

    public Path read(String name, boolean author) {
        var file = uploads.resolve(name);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)
                || (!author && !images.isPublic(PREFIX + name))) {
            throw new ContentException(NOT_FOUND, "文件不可用。");
        }
        return file;
    }
}
