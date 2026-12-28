package io.github.lvpgit.blog.module.media.service;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.HexFormat;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.Stream;

import javax.imageio.ImageIO;

import io.github.lvpgit.blog.common.exception.ContentException;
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

    @Test
    void boundsSizesAndKeepsSmallAndAnimatedImagesIntact() throws Exception {
        Path original = image("png", 1600, 900);
        byte[] bytes = Files.readAllBytes(original);
        assertThatThrownBy(() -> ImageVariants.resize(original, 481)).isInstanceOf(ContentException.class);
        assertThat(ImageVariants.resize(original, 1920)).isEqualTo(original);
        var scaled = ImageVariants.resize(original, 800);
        var frame = ImageIO.read(scaled.toFile());
        assertThat(frame.getWidth()).isEqualTo(800);
        assertThat(frame.getHeight()).isEqualTo(450);
        assertThat(frame.getRGB(10, 440) >>> 24).isZero();
        assertThat(Files.size(scaled)).isLessThan(bytes.length);
        assertThat(Files.readAllBytes(original)).isEqualTo(bytes);
        Path gif = image("gif", 640, 480);
        assertThat(ImageVariants.resize(gif, 320)).isEqualTo(gif);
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
        var scaled = ImageIO.read(ImageVariants.resize(original, 320).toFile());
        assertThat(scaled.getWidth()).isEqualTo(320);
        assertThat(scaled.getHeight()).isBetween(568, 569);
        var thumbnail = ImageIO.read(ImageVariants.thumbnail(original).toFile());
        assertThat(thumbnail.getHeight()).isGreaterThan(thumbnail.getWidth());
    }

    @Test
    void concurrentReadsSeeCompleteFilesAndCachesCanBeRebuilt() throws Exception {
        Path original = image("jpg", 1600, 900);
        Callable<Path> request = () -> ImageVariants.resize(original, 320);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (var response : pool.invokeAll(Stream.generate(() -> request).limit(8).toList())) {
                assertThat(ImageIO.read(response.get().toFile()).getWidth()).isEqualTo(320);
            }
        }
        Path cached = request.call();
        try (var files = Files.list(cached.getParent())) {
            assertThat(files).containsExactly(cached);
        }
        Path thumb = ImageVariants.thumbnail(original);
        var previous = FileTime.fromMillis(1_700_000_000_000L);
        Files.setLastModifiedTime(cached, previous);
        Files.setLastModifiedTime(thumb, previous);
        assertThat(Files.getLastModifiedTime(request.call())).isEqualTo(previous);
        assertThat(Files.getLastModifiedTime(ImageVariants.thumbnail(original))).isEqualTo(previous);
        Files.delete(cached);
        assertThat(ImageIO.read(request.call().toFile()).getHeight()).isEqualTo(180);
    }
}
