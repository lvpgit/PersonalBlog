package io.github.lvpgit.blog.module.media.service;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

import javax.imageio.ImageIO;
import javax.imageio.stream.FileImageInputStream;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.media.dto.ImageSize;
import net.coobird.thumbnailator.Thumbnails;
import net.coobird.thumbnailator.util.exif.ExifFilterUtils;
import net.coobird.thumbnailator.util.exif.ExifUtils;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.INVALID;
import static io.github.lvpgit.blog.common.exception.ContentException.Reason.NOT_FOUND;

final class ImageVariants {
    private static final int HEADER_ONLY = 0;
    private static final int THUMBNAIL = 480;
    private static final Set<Integer> WIDTHS = Set.of(320, 800, 1280, 1920);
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

    static Path resize(Path original, int width) throws IOException {
        if (!WIDTHS.contains(width)) throw new ContentException(INVALID, "不支持的图片宽度。");
        if (original.toString().endsWith(".gif")) return original;
        return cached(original, width);
    }

    static Path thumbnail(Path original) throws IOException {
        return cached(original, THUMBNAIL);
    }

    // 原图的 UUID 不复用。缓存目录只存派生文件，不能绕过原图的可见性检查直接读取。
    private static Path cached(Path original, int width) throws IOException {
        String name = original.getFileName().toString();
        String key = width == THUMBNAIL ? name + ".thumb.png" : width + "-" + name;
        Path file = original.resolveSibling(".variants-v1").resolve(key);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            // 固定数量的锁限制同时解码的图片数，缓存命中不加锁。
            synchronized (LOCKS[Math.floorMod(file.hashCode(), LOCKS.length)]) {
                if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) generate(original, file, width);
            }
        }
        // 缩放没有节省流量时用空文件记录决定，避免每次请求都重新解码。
        return Files.size(file) == 0 ? original : file;
    }

    private static void generate(Path original, Path file, int width) throws IOException {
        Preview image;
        try {
            image = preview(new FileImageInputStream(original.toFile()), width);
        } catch (ContentException error) {
            throw new ContentException(NOT_FOUND, "图片不可用。");
        }
        Files.createDirectories(file.getParent());
        var tmp = Files.createTempFile(file.getParent(), "image-", ".tmp");
        try {
            if (image.frame() != null) {
                boolean thumbnail = width == THUMBNAIL;
                var frame = image.frame();
                if (!thumbnail && frame.getWidth() > width) frame = Thumbnails.of(frame).width(width).asBufferedImage();
                ImageIO.write(frame, thumbnail ? "png" : image.extension().substring(1), tmp.toFile());
                if (!thumbnail && Files.size(tmp) >= Files.size(original)) Files.write(tmp, new byte[0]);
            }
            Files.move(tmp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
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
