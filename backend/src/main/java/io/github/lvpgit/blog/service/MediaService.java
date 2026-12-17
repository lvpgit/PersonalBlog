package io.github.lvpgit.blog.service;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLConnection;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import javax.imageio.ImageIO;

import io.github.lvpgit.blog.dto.LibraryImage;
import io.github.lvpgit.blog.entity.ImageLinks;
import io.github.lvpgit.blog.exception.ContentException;
import io.github.lvpgit.blog.mapper.ArticleMapper;
import io.github.lvpgit.blog.mapper.ImageMapper;
import io.github.lvpgit.blog.mapper.ProfileMapper;
import io.github.lvpgit.blog.mapper.ProjectMapper;
import io.github.lvpgit.blog.mapper.SiteSettingMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import static io.github.lvpgit.blog.entity.ImageLinks.PREFIX;
import static io.github.lvpgit.blog.exception.ContentException.Reason.INVALID;
import static io.github.lvpgit.blog.exception.ContentException.Reason.NOT_FOUND;
import static java.util.stream.Collectors.*;

@Service
public class MediaService {
    private static final Pattern IMAGE = Pattern.compile(ImageLinks.FILE);
    private final ImageMapper images;
    private final Path uploads;
    private final ArticleMapper articles;
    private final SiteSettingMapper settings;
    private final ProfileMapper profiles;
    private final ProjectMapper projects;

    public MediaService(@Value("${blog.uploads}") Path uploads, ArticleMapper articles, SiteSettingMapper settings,
                        ProfileMapper profiles, ProjectMapper projects, ImageMapper images) {
        this.images = images;
        this.uploads = uploads;
        this.articles = articles;
        this.settings = settings;
        this.profiles = profiles;
        this.projects = projects;
    }

    public String upload(InputStream source, String originalName) throws IOException {
        try (var input = new BufferedInputStream(source)) {
            String extension = switch (URLConnection.guessContentTypeFromStream(input)) {
                case "image/jpeg" -> ".jpg";
                case "image/png" -> ".png";
                case "image/gif" -> ".gif";
                case null, default -> throw new ContentException(INVALID, "请选择 JPG、PNG 或 GIF 图片。");
            };
            String url = store(input, extension);
            if (originalName != null && !originalName.isBlank()) {
                String name = originalName.replace('\\', '/');
                name = name.substring(name.lastIndexOf('/') + 1);
                images.remember(url, name.substring(0, Math.min(name.length(), 255)));
            }
            return url;
        }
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

    // 只解码首帧，按原图尺寸采样，图库缩略图不写入上传目录。
    public byte[] thumbnail(String name) throws IOException {
        try (var stream = ImageIO.createImageInputStream(read(name, true).toFile())) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw new ContentException(NOT_FOUND, "图片不可用。");
            var reader = readers.next();
            try {
                reader.setInput(stream);
                int step = Math.ceilDiv(Math.max(reader.getWidth(0), reader.getHeight(0)), 480);
                var params = reader.getDefaultReadParam();
                params.setSourceSubsampling(step, step, 0, 0);
                var output = new ByteArrayOutputStream();
                ImageIO.write(reader.read(0, params), "png", output);
                return output.toByteArray();
            } finally {
                reader.dispose();
            }
        }
    }

    public String uploadResume(InputStream source) throws IOException {
        try (var input = new BufferedInputStream(source)) {
            input.mark(5);
            if (!"%PDF-".equals(new String(input.readNBytes(5), StandardCharsets.US_ASCII))) {
                throw new ContentException(INVALID, "请选择 PDF 格式的简历。");
            }
            input.reset();
            return store(input, ".pdf");
        }
    }

    private String store(InputStream input, String extension) throws IOException {
        String name = UUID.randomUUID() + extension;
        Files.createDirectories(uploads);
        Files.copy(input, uploads.resolve(name));
        return PREFIX + name;
    }

    public void checkFiles(String... urls) {
        for (String url : urls) {
            if (!url.isEmpty() && !Files.isRegularFile(uploads.resolve(url.substring(PREFIX.length())))) {
                throw new ContentException(INVALID, "文件不存在，请重新上传。");
            }
        }
    }

    private boolean isPublic(String url) {
        if (profiles.referencesFile(url)) return true;
        return !url.endsWith(".pdf") && (settings.usesLogo(url)
                || projects.referencesImage(url) || articles.referencesPublishedImage(url));
    }

    public Path read(String name, boolean author) {
        var file = uploads.resolve(name);
        if (!Files.isRegularFile(file) || (!author && !isPublic(PREFIX + name))) {
            throw new ContentException(NOT_FOUND, "文件不可用。");
        }
        return file;
    }
}
