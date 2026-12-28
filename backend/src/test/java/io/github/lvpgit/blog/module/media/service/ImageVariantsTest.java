package io.github.lvpgit.blog.module.media.service;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import javax.imageio.ImageIO;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.media.dto.ImageCache;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.assertj.core.api.Assertions.*;

class ImageVariantsTest {
    @TempDir Path folder;

    private Path image(String format, int width, int height) throws Exception {
        var picture = new BufferedImage(width, height, format.equals("png")
                ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
        var g = picture.createGraphics();
        g.setColor(new Color(39, 92, 128));
        g.fillRect(0, 0, width, height / 2);
        g.dispose();
        Path file = folder.resolve("test." + format);
        ImageIO.write(picture, format, file.toFile());
        return file;
    }

    private BufferedImage decode(byte[] data) throws IOException {
        return ImageIO.read(new ByteArrayInputStream(data));
    }

    private Path cacheFile(String name) {
        return folder.resolve(".variants-v1").resolve(name);
    }

    @Test
    void boundsSizesAndKeepsSmallAndAnimatedImagesIntact() throws Exception {
        Path original = image("png", 1600, 900);
        byte[] bytes = Files.readAllBytes(original);
        assertThatThrownBy(() -> ImageVariants.resize(original, 481)).isInstanceOf(ContentException.class);
        assertThat(ImageVariants.resize(original, 1920)).isEmpty();
        var scaled = ImageVariants.resize(original, 800);
        var frame = decode(scaled);
        assertThat(frame.getWidth()).isEqualTo(800);
        assertThat(frame.getHeight()).isEqualTo(450);
        assertThat(frame.getRGB(10, 440) >>> 24).isZero();
        assertThat(scaled.length).isLessThan(bytes.length);
        assertThat(Files.readAllBytes(original)).isEqualTo(bytes);
        Path gif = image("gif", 640, 480);
        assertThat(ImageVariants.resize(gif, 320)).isEmpty();
    }

    @Test
    void phonePhotoOrientationAppliesToLayoutThumbnailsAndReadingSizes() throws Exception {
        Path original = image("jpg", 1600, 900);
        byte[] source = Files.readAllBytes(original);
        // 保留 ImageIO 写出的 JFIF 首段，再加方向 6（顺时针旋转 90 度）的 EXIF 段。
        int offset = 4 + Byte.toUnsignedInt(source[5]);
        try (var out = Files.newOutputStream(original)) {
            out.write(source, 0, offset);
            out.write(HexFormat.of().parseHex("ffe1002245786966000049492a0008000000010012010300010000000600000000000000"));
            out.write(source, offset, source.length - offset);
        }
        var size = ImageVariants.size(original).orElseThrow();
        assertThat(size.width()).isEqualTo(900);
        assertThat(size.height()).isEqualTo(1600);
        var scaled = decode(ImageVariants.resize(original, 320));
        assertThat(scaled.getWidth()).isEqualTo(320);
        assertThat(scaled.getHeight()).isBetween(568, 569);
        var thumbnail = decode(ImageVariants.thumbnail(original));
        assertThat(thumbnail.getHeight()).isGreaterThan(thumbnail.getWidth());
    }

    @Test
    void clearingCacheIgnoresOriginalsDocumentsOtherFilesAndSubdirectories() throws Exception {
        var original = Files.move(image("jpg", 1600, 900), folder.resolve(UUID.randomUUID() + ".jpg"));
        var bytes = Files.readAllBytes(original);
        var thumb = cacheFile(original.getFileName() + ".thumb.png");
        var variant = cacheFile("320-" + original.getFileName());
        assertThat(ImageVariants.thumbnail(original)).isEqualTo(Files.readAllBytes(thumb));
        assertThat(ImageVariants.resize(original, 320)).isEqualTo(Files.readAllBytes(variant));
        ImageVariants.resize(original, 1920); // 不需要缩小时缓存的是零字节标记。
        var directory = thumb.getParent();
        var other = Files.writeString(directory.resolve("800-not-uploaded.jpg"), "other");
        var resume = Files.writeString(folder.resolve(UUID.randomUUID() + ".pdf"), "resume");
        var temp = Files.writeString(directory.resolve("image-1.tmp"), "writing");
        var nested = Files.createDirectory(directory.resolve(UUID.randomUUID() + ".gif.thumb.png"));
        var expected = new ImageCache(3, Files.size(thumb) + Files.size(variant));
        assertThat(ImageVariants.cache(folder, false)).isEqualTo(expected);
        assertThat(ImageVariants.cache(folder, true)).isEqualTo(expected);
        assertThat(ImageVariants.cache(folder, false)).isEqualTo(new ImageCache(0, 0));
        assertThat(original).hasBinaryContent(bytes);
        assertThat(resume).hasContent("resume");
        assertThat(other).hasContent("other");
        assertThat(temp).hasContent("writing");
        assertThat(nested).isDirectory();
        assertThat(thumb).doesNotExist();
        assertThat(variant).doesNotExist();
        assertThat(ImageVariants.thumbnail(original)).isNotEmpty();
        assertThat(thumb).exists();
        assertThat(decode(ImageVariants.resize(original, 320)).getWidth()).isEqualTo(320);
    }

    @Test
    void concurrentClearsRetireEachFileOnceWithoutInterruptingAnOpenReader() throws Exception {
        var original = Files.move(image("jpg", 1600, 900), folder.resolve(UUID.randomUUID() + ".jpg"));
        var thumb = cacheFile(original.getFileName() + ".thumb.png");
        byte[] bytes = ImageVariants.thumbnail(original);
        Callable<ImageCache> clear = () -> ImageVariants.cache(folder, true);
        try (var reader = Files.newInputStream(thumb); var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            long removed = 0;
            for (var result : pool.invokeAll(Stream.generate(() -> clear).limit(8).toList())) {
                removed += result.get().bytes();
            }
            assertThat(removed).isEqualTo(bytes.length);
            assertThat(ImageVariants.cache(folder, true).files()).isZero();
            assertThat(ImageVariants.thumbnail(original)).isEqualTo(bytes);
            assertThat(reader.readAllBytes()).isEqualTo(bytes);
        }
        try (var files = Files.list(thumb.getParent())) {
            assertThat(files).containsExactlyInAnyOrder(thumb, thumb.resolveSibling(".write.lock"));
        }
    }

    @Test
    void repeatedClearsCannotInvalidateAnInFlightThumbnail() throws Exception {
        var original = Files.move(image("png", 48, 48), folder.resolve(UUID.randomUUID() + ".png"));
        var expected = ImageVariants.thumbnail(original);
        var jobs = IntStream.range(0, 8).<Callable<Void>>mapToObj(worker -> () -> {
            for (int i = 0; i < 64; i++) {
                if (worker < 2) ImageVariants.cache(folder, true);
                else assertThat(ImageVariants.thumbnail(original)).isEqualTo(expected);
            }
            return null;
        }).toList();
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (var result : pool.invokeAll(jobs)) result.get();
        }
    }

    @Test
    void concurrentReadsSeeCompleteFilesAndCachesCanBeRebuilt() throws Exception {
        Path original = image("jpg", 1600, 900);
        Callable<byte[]> request = () -> ImageVariants.resize(original, 320);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (var response : pool.invokeAll(Stream.generate(() -> request).limit(8).toList())) {
                assertThat(decode(response.get()).getWidth()).isEqualTo(320);
            }
        }
        Path cached = cacheFile("320-" + original.getFileName());
        try (var files = Files.list(cached.getParent())) {
            assertThat(files).containsExactlyInAnyOrder(cached, cached.resolveSibling(".write.lock"));
        }
        Path thumb = cacheFile(original.getFileName() + ".thumb.png");
        var preview = ImageVariants.thumbnail(original);
        var previous = FileTime.fromMillis(1_700_000_000_000L);
        Files.setLastModifiedTime(cached, previous);
        Files.setLastModifiedTime(thumb, previous);
        assertThat(request.call()).isEqualTo(Files.readAllBytes(cached));
        assertThat(ImageVariants.thumbnail(original)).isEqualTo(preview);
        assertThat(Files.getLastModifiedTime(cached)).isEqualTo(previous);
        assertThat(Files.getLastModifiedTime(thumb)).isEqualTo(previous);
        Files.delete(cached);
        assertThat(decode(request.call()).getHeight()).isEqualTo(180);
    }
}
