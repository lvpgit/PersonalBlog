package io.github.lvpgit.blog.module.media.service;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import javax.imageio.ImageIO;
import javax.imageio.stream.FileImageInputStream;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.media.dto.ImageCache;
import io.github.lvpgit.blog.module.media.dto.ImageSize;
import net.coobird.thumbnailator.Thumbnails;
import net.coobird.thumbnailator.util.exif.ExifFilterUtils;
import net.coobird.thumbnailator.util.exif.ExifUtils;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.INVALID;
import static io.github.lvpgit.blog.common.exception.ContentException.Reason.NOT_FOUND;

final class ImageVariants {
    private static final String DIRECTORY = ".variants-v1";
    private static final int HEADER_ONLY = 0;
    private static final int THUMBNAIL = 480;
    private static final Set<Integer> WIDTHS = Set.of(320, 800, 1280, 1920);
    private static final Pattern CACHE_NAME = Pattern.compile(
            WIDTHS.stream().map(String::valueOf).collect(Collectors.joining("|", "(?:", ")-"))
                    + ImageLinks.FILE + "|" + ImageLinks.FILE + "\\.thumb\\.png");
    private static final Object[] LOCKS = { new Object(), new Object(), new Object(), new Object() };

    static String extension(byte[] bytes) {
        return preview(new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes)), THUMBNAIL).extension();
    }

    static Optional<ImageSize> size(Path original) {
        if (!Files.isRegularFile(original, LinkOption.NOFOLLOW_LINKS)) return Optional.empty();
        try {
            return Optional.of(preview(new FileImageInputStream(original.toFile()), HEADER_ONLY).size());
        } catch (IOException | ContentException unavailable) {
            // 老文章的配图可能已丢失或损坏，仍然展示正文。
            return Optional.empty();
        }
    }

    // 空字节表示沿用原图，和磁盘上的空标记一致。
    static byte[] resize(Path original, int width) throws IOException {
        if (!WIDTHS.contains(width)) throw new ContentException(INVALID, "不支持的图片宽度。");
        if (original.toString().endsWith(".gif")) return new byte[0];
        return cached(original, width);
    }

    static byte[] thumbnail(Path original) throws IOException {
        return cached(original, THUMBNAIL);
    }

    // 只处理本站生成的缓存，不碰原图、临时文件、子目录和符号链接。
    static ImageCache cache(Path uploads, boolean clear) throws IOException {
        Path directory = uploads.resolve(DIRECTORY);
        if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)) return new ImageCache(0, 0);
        long count = 0;
        long bytes = 0;
        try (var files = Files.newDirectoryStream(directory)) {
            for (Path file : files) {
                if (!CACHE_NAME.matcher(file.getFileName().toString()).matches()) continue;
                try {
                    var info = Files.readAttributes(file, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
                    if (!info.isRegularFile()) continue;
                    if (clear) retire(file);
                    count++;
                    bytes += info.size();
                } catch (NoSuchFileException ignored) {
                    // 其他实例刚刚清理过。
                }
            }
        }
        return new ImageCache(count, bytes);
    }

    static void remove(Path original) throws IOException {
        Path directory = original.resolveSibling(DIRECTORY);
        if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)) return;
        removeVariant(variant(original, THUMBNAIL));
        for (int width : WIDTHS) removeVariant(variant(original, width));
    }

    private static void removeVariant(Path file) throws IOException {
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) return;
        try {
            retire(file);
        } catch (NoSuchFileException ignored) {
            // 缓存清理已同时移除这份文件。
        }
    }

    // Windows 上，仍有人读取的文件删除后会暂时占住原名。先原子改名，让新请求可以立即重建。
    private static void retire(Path file) throws IOException {
        Path retired = file.resolveSibling("retired-" + UUID.randomUUID() + ".tmp");
        move(file, retired);
        Files.delete(retired);
    }

    // JVM 内避免重复申请同一把文件锁。实例间只在发布或移走缓存的瞬间互斥，解码和命中读取不加锁。
    private static synchronized void move(Path source, Path target) throws IOException {
        try (var channel = FileChannel.open(source.resolveSibling(".write.lock"),
                StandardOpenOption.CREATE, StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS);
             var lock = channel.lock()) {
            if (Files.isRegularFile(target, LinkOption.NOFOLLOW_LINKS)) return;
            Files.move(source, target, StandardCopyOption.ATOMIC_MOVE);
        }
    }

    private static Path variant(Path original, int width) {
        String name = original.getFileName().toString();
        String key = width == THUMBNAIL ? name + ".thumb.png" : width + "-" + name;
        return original.resolveSibling(DIRECTORY).resolve(key);
    }

    // 原图的 UUID 不复用。缓存目录只存派生文件，不能绕过原图的可见性检查直接读取。
    private static byte[] cached(Path original, int width) throws IOException {
        Path file = variant(original, width);
        if (Files.isSymbolicLink(file.getParent())) throw new IOException("图片缓存目录不能是符号链接。");
        byte[] bytes = readCache(file);
        if (bytes != null) return bytes;
        // 固定数量的锁限制同时解码的图片数，缓存命中不加锁。
        synchronized (LOCKS[Math.floorMod(file.hashCode(), LOCKS.length)]) {
            bytes = readCache(file);
            return bytes != null ? bytes : generate(original, file, width);
        }
    }

    private static byte[] readCache(Path file) throws IOException {
        try (var input = Files.newInputStream(file, LinkOption.NOFOLLOW_LINKS)) {
            return input.readAllBytes();
        } catch (NoSuchFileException missing) {
            return null;
        }
    }

    private static byte[] generate(Path original, Path file, int width) throws IOException {
        Preview image;
        try {
            image = preview(new FileImageInputStream(original.toFile()), width);
        } catch (ContentException | FileNotFoundException error) {
            throw new ContentException(NOT_FOUND, "图片不可用。");
        }
        Files.createDirectories(file.getParent());
        if (!Files.isDirectory(file.getParent(), LinkOption.NOFOLLOW_LINKS)) {
            throw new IOException("图片缓存路径不是目录。");
        }
        var tmp = Files.createTempFile(file.getParent(), "image-", ".tmp");
        try {
            if (image.frame() != null) {
                boolean thumbnail = width == THUMBNAIL;
                var frame = image.frame();
                if (!thumbnail && frame.getWidth() > width) frame = Thumbnails.of(frame).width(width).asBufferedImage();
                ImageIO.write(frame, thumbnail ? "png" : image.extension().substring(1), tmp.toFile());
                if (!thumbnail && Files.size(tmp) >= Files.size(original)) Files.write(tmp, new byte[0]);
            }
            // 先读取本次响应，再发布缓存。即使另一实例立即清理，也不需要重新打开已移走的文件。
            byte[] bytes = Files.readAllBytes(tmp);
            move(tmp, file);
            if (!Files.isRegularFile(original, LinkOption.NOFOLLOW_LINKS)) {
                removeVariant(file);
                throw new ContentException(NOT_FOUND, "图片不可用。");
            }
            return bytes;
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    private record Preview(String extension, ImageSize size, BufferedImage frame) {}

    private static Preview preview(ImageInputStream input, int target) {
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
                boolean jpeg = extension.equals(".jpg");
                reader.setInput(input, true, !jpeg);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                int side = Math.max(width, height);
                if (side > 32_768 || (long) width * height > 50_000_000) {
                    throw new ContentException(INVALID, "图片最长边不能超过 32768 像素，总像素不能超过 5000 万。");
                }
                // 手机竖拍的 JPEG 可能以横向像素存储。排版尺寸和缩放都以实际显示方向为准。
                var orientation = jpeg ? ExifUtils.getExifOrientation(reader, 0) : null;
                var size = switch (orientation) {
                    case LEFT_TOP, RIGHT_TOP, RIGHT_BOTTOM, LEFT_BOTTOM -> new ImageSize(height, width);
                    case null, default -> new ImageSize(width, height);
                };
                if (target == HEADER_ONLY || target != THUMBNAIL && size.width() <= target) {
                    return new Preview(extension, size, null);
                }
                // 超长截图也先采样，避免只为预览在内存展开完整的 5000 万像素。
                int step = target == THUMBNAIL ? Math.ceilDiv(side, THUMBNAIL)
                        : Math.max(Math.ceilDiv(side, 4096), size.width() / (target * 2));
                var params = reader.getDefaultReadParam();
                params.setSourceSubsampling(step, step, 0, 0);
                var frame = reader.read(0, params);
                if (orientation != null) frame = ExifFilterUtils.getFilterForOrientation(orientation).apply(frame);
                return new Preview(extension, size, frame);
            } finally {
                reader.dispose();
            }
        } catch (IOException | IllegalArgumentException error) {
            throw invalidImage();
        }
    }

    private static ContentException invalidImage() {
        return new ContentException(INVALID, "请选择可正常打开的 JPG、PNG 或 GIF 图片。");
    }
}
