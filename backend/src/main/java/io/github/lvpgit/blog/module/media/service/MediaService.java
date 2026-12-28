package io.github.lvpgit.blog.module.media.service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.media.dto.ImageSize;
import io.github.lvpgit.blog.module.media.dto.LibraryImage;
import io.github.lvpgit.blog.module.media.mapper.ImageMapper;
import org.apache.pdfbox.Loader;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.ConcurrentLruCache;

import static io.github.lvpgit.blog.module.media.ImageLinks.PREFIX;
import static io.github.lvpgit.blog.common.exception.ContentException.Reason.INVALID;
import static io.github.lvpgit.blog.common.exception.ContentException.Reason.NOT_FOUND;
import static java.util.stream.Collectors.*;

@Service
public class MediaService {
    private static final Pattern IMAGE = Pattern.compile(ImageLinks.FILE);
    private final ImageMapper images;
    private final Path uploads;
    private final ConcurrentLruCache<Path, Optional<ImageSize>> sizes = new ConcurrentLruCache<>(1024, ImageVariants::size);

    public MediaService(@Value("${blog.uploads}") Path uploads, ImageMapper images) {
        this.uploads = uploads;
        this.images = images;
    }

    public String upload(byte[] bytes, String originalName) throws IOException {
        String url = store(bytes, ImageVariants.extension(bytes));
        if (originalName != null && !originalName.isBlank()) {
            String name = originalName.replace('\\', '/');
            name = name.substring(name.lastIndexOf('/') + 1);
            images.remember(url, name.substring(0, Math.min(name.length(), 255)));
        }
        return url;
    }

    public List<LibraryImage> library() throws IOException {
        if (!Files.isDirectory(uploads)) return List.of();
        var names = images.names().stream().collect(toMap(ImageMapper.Upload::url, ImageMapper.Upload::name));
        var usages = images.usages().stream().collect(groupingBy(LibraryImage.Usage::url));
        var result = new ArrayList<LibraryImage>();
        // 老文件没有原名记录。以实际存在的图片为准，不读取 PDF 和子目录。
        try (var files = Files.newDirectoryStream(uploads)) {
            for (var file : files) {
                String key = file.getFileName().toString();
                if (!IMAGE.matcher(key).matches()) continue;
                var info = Files.readAttributes(file, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
                if (!info.isRegularFile()) continue;
                String url = PREFIX + key;
                result.add(new LibraryImage(url, names.getOrDefault(url, key), info.size(),
                        info.lastModifiedTime().toMillis(), usages.getOrDefault(url, List.of())));
            }
        }
        result.sort(Comparator.comparingLong(LibraryImage::uploadedAt).reversed().thenComparing(LibraryImage::url));
        return result;
    }

    // 已公开文章的排版只需要宽高。复用不可变原图的尺寸，访问权限仍由 read 逐次核对。
    public Map<String, ImageSize> imageSizes(String body) {
        if (!body.contains(PREFIX)) return Map.of();
        var result = new HashMap<String, ImageSize>();
        for (String url : ImageLinks.in(body)) {
            String name = url.substring(PREFIX.length());
            if (IMAGE.matcher(name).matches()) {
                sizes.get(uploads.resolve(name)).ifPresent(size -> result.put(url, size));
            }
        }
        return result;
    }

    public Path thumbnail(String name) throws IOException {
        return ImageVariants.thumbnail(read(name, true));
    }

    public Path read(String name, boolean author, Integer width) throws IOException {
        Path original = read(name, author);
        if (width == null || name.endsWith(".pdf")) return original;
        return ImageVariants.resize(original, width);
    }

    public String uploadResume(byte[] bytes) throws IOException {
        try (var pdf = Loader.loadPDF(bytes)) {
            if (pdf.getNumberOfPages() == 0) throw new ContentException(INVALID, "PDF 简历至少需要一页。");
        } catch (IOException error) {
            throw new ContentException(INVALID, "请选择无需密码即可打开的 PDF 简历。");
        }
        return store(bytes, ".pdf");
    }

    private String store(byte[] bytes, String extension) throws IOException {
        String name = UUID.randomUUID() + extension;
        Files.createDirectories(uploads);
        Files.write(uploads.resolve(name), bytes, StandardOpenOption.CREATE_NEW);
        return PREFIX + name;
    }

    public void checkFiles(String... urls) {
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
