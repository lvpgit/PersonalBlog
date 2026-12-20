package io.github.lvpgit.blog.service;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

import javax.imageio.ImageIO;
import javax.imageio.stream.FileImageInputStream;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;

import io.github.lvpgit.blog.dto.LibraryImage;
import io.github.lvpgit.blog.entity.ImageLinks;
import io.github.lvpgit.blog.exception.ContentException;
import io.github.lvpgit.blog.mapper.ArticleMapper;
import io.github.lvpgit.blog.mapper.ImageMapper;
import io.github.lvpgit.blog.mapper.ProfileMapper;
import io.github.lvpgit.blog.mapper.ProjectMapper;
import io.github.lvpgit.blog.mapper.SiteSettingMapper;
import org.apache.pdfbox.Loader;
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

    public String upload(byte[] bytes, String originalName) throws IOException {
        var image = preview(new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes)));
        String url = store(bytes, image.extension());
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

    // 上传校验与图库共用一次首帧采样逻辑，原图保留动画和分辨率。
    private record Preview(String extension, BufferedImage frame) {}

    private Preview preview(ImageInputStream input) {
        try (input) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalidImage();
            var reader = readers.next();
            try {
                String extension = switch (reader.getFormatName().toLowerCase(Locale.ROOT)) {
                    case "jpeg" -> ".jpg";
                    case "png" -> ".png";
                    case "gif" -> ".gif";
                    default -> throw invalidImage();
                };
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                int side = Math.max(width, height);
                if (side > 32_768 || (long) width * height > 50_000_000) {
                    throw new ContentException(INVALID, "图片最长边不能超过 32768 像素，总像素不能超过 5000 万。");
                }
                int step = Math.ceilDiv(side, 480);
                var params = reader.getDefaultReadParam();
                params.setSourceSubsampling(step, step, 0, 0);
                return new Preview(extension, reader.read(0, params));
            } finally {
                reader.dispose();
            }
        } catch (IOException | IllegalArgumentException error) {
            throw invalidImage();
        }
    }

    private ContentException invalidImage() {
        return new ContentException(INVALID, "请选择可正常打开的 JPG、PNG 或 GIF 图片。");
    }

    public byte[] thumbnail(String name) throws IOException {
        var file = read(name, true);
        Preview image;
        try {
            image = preview(new FileImageInputStream(file.toFile()));
        } catch (ContentException error) {
            throw new ContentException(NOT_FOUND, "图片不可用。");
        }
        var output = new ByteArrayOutputStream();
        ImageIO.write(image.frame(), "png", output);
        return output.toByteArray();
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

    private boolean isPublic(String url) {
        if (profiles.referencesFile(url)) return true;
        return !url.endsWith(".pdf") && (settings.usesLogo(url)
                || projects.referencesImage(url) || articles.referencesPublishedImage(url));
    }

    public Path read(String name, boolean author) {
        var file = uploads.resolve(name);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || (!author && !isPublic(PREFIX + name))) {
            throw new ContentException(NOT_FOUND, "文件不可用。");
        }
        return file;
    }
}
