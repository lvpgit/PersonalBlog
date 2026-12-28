package io.github.lvpgit.blog.module.media.service;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.Stream;

import javax.imageio.ImageIO;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.service.ArticleService;
import io.github.lvpgit.blog.module.media.dto.ImageUpload;
import io.github.lvpgit.blog.module.media.dto.LibraryImage;
import io.github.lvpgit.blog.module.media.mapper.ImageMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import static io.github.lvpgit.blog.module.media.ImageLinks.PREFIX;
import static io.github.lvpgit.blog.module.media.service.ImageCatalog.Action.*;
import static org.assertj.core.api.Assertions.*;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

@SpringBootTest
@ActiveProfiles("test")
class ImageStorageTest {
    @TempDir static Path folder;
    @Autowired ImageCatalog catalog;
    @Autowired ImageMapper images;
    @Autowired ArticleService articles;
    @Autowired MediaService media;
    @Autowired TransactionTemplate transaction;

    @DynamicPropertySource
    static void uploads(DynamicPropertyRegistry registry) {
        registry.add("blog.uploads", () -> folder.toString());
    }

    private static byte[] picture(int color) throws Exception {
        var image = new BufferedImage(960, 540, BufferedImage.TYPE_INT_RGB);
        image.setRGB(0, 0, color);
        var output = new ByteArrayOutputStream();
        ImageIO.write(image, "png", output);
        return output.toByteArray();
    }

    private LibraryImage find(String url) throws Exception {
        return catalog.list(true).stream().filter(i -> i.url().equals(url)).findFirst().orElseThrow();
    }

    @Test
    void concurrentUploadsShareOneOriginalAndReportItsCurrentVisibility() throws Exception {
        var bytes = picture(1);
        Callable<ImageUpload> upload = () -> catalog.upload(bytes, "new.png");
        String url;
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var results = pool.invokeAll(Stream.generate(() -> upload).limit(8).toList());
            url = results.getFirst().get().url();
            int created = 0;
            for (var result : results) {
                assertThat(result.get().url()).isEqualTo(url);
                assertThat(result.get().visible()).isFalse();
                if (!result.get().reused()) created++;
            }
            assertThat(created).isOne();
        }
        var article = new Article();
        article.id = "reused-image";
        article.title = "公开图";
        article.body = "![](" + url + ")";
        var entry = articles.save(article, true, null, null);
        assertThat(catalog.upload(bytes, "renamed.png")).isEqualTo(new ImageUpload(url, true, true));
        assertThat(find(url).name()).isEqualTo("new.png");
        articles.manage(article.id, ArticleService.Action.WITHDRAW, entry.changedAt());
        assertThat(upload.call().visible()).isFalse();
        assertThatThrownBy(() -> catalog.manage(url.substring(PREFIX.length()), TRASH, 0))
                .isInstanceOf(ContentException.class).hasMessageContaining("引用");
    }

    @Test
    void trashRetainsTheOriginalAndStaleTabsCannotPurgeAfterRestore() throws Exception {
        var bytes = picture(2);
        var url = catalog.upload(bytes, "diagram.png").url();
        var name = url.substring(PREFIX.length());
        var file = folder.resolve(name);
        var cache = folder.resolve(".variants-v1");
        var thumb = cache.resolve(name + ".thumb.png");
        var variant = cache.resolve("320-" + name);
        assertThat(media.thumbnail(name).getContentAsByteArray()).isEqualTo(Files.readAllBytes(thumb));
        media.read(name, true, 320);
        assertThat(variant).exists();
        assertThatThrownBy(() -> catalog.manage(name, PURGE, 0)).isInstanceOf(ContentException.class);
        catalog.manage(name, TRASH, 0);
        assertThat(catalog.list(false)).extracting(LibraryImage::url).doesNotContain(url);
        var trashed = find(url);
        assertThat(trashed.trashedAt()).isPositive();
        assertThat(Files.readAllBytes(file)).isEqualTo(bytes);
        assertThatThrownBy(() -> media.read(name, false)).isInstanceOf(ContentException.class);
        assertThatThrownBy(() -> catalog.upload(bytes, "copy.png")).isInstanceOf(ContentException.class).hasMessageContaining("恢复");
        var article = new Article();
        article.id = "stale-image";
        article.title = "旧编辑器";
        article.body = "![](" + url + ")";
        assertThatThrownBy(() -> articles.save(article, false, null, null)).hasMessageContaining("回收站");
        assertThatThrownBy(() -> media.checkFiles(url)).hasMessageContaining("回收站");
        catalog.manage(name, RESTORE, trashed.version());
        assertThat(find(url).trashedAt()).isNull();
        assertThat(catalog.upload(bytes, "again.png").url()).isEqualTo(url);
        catalog.manage(name, TRASH, find(url).version());
        assertThatThrownBy(() -> catalog.manage(name, PURGE, trashed.version())).hasMessageContaining("状态");
        assertThat(file).exists();
        catalog.manage(name, PURGE, find(url).version());
        assertThat(file).doesNotExist();
        assertThat(thumb).doesNotExist();
        assertThat(variant).doesNotExist();
        assertThat(catalog.list(true)).extracting(LibraryImage::url).doesNotContain(url);
        assertThatThrownBy(() -> articles.save(article, true, null, null)).hasMessageContaining("不存在");
        assertThat(catalog.upload(bytes, "again.png").url()).isNotEqualTo(url);
    }

    @Test
    void startupIndexesOldCopiesWithoutMergingAndFinishesOnlyConfirmedDeletes() throws Exception {
        var bytes = picture(3);
        String first = UUID.randomUUID() + ".png";
        String second = UUID.randomUUID() + ".png";
        Files.write(folder.resolve(first), bytes);
        Files.write(folder.resolve(second), bytes);
        images.remember(PREFIX + first, "legacy.png", null);
        catalog.run(null);
        assertThat(find(PREFIX + first).name()).isEqualTo("legacy.png");
        assertThat(find(PREFIX + second).name()).isEqualTo(second);
        catalog.manage(first, TRASH, 0);
        assertThat(catalog.upload(bytes, "copy.png")).isEqualTo(new ImageUpload(PREFIX + second, true, false));
        catalog.manage(second, TRASH, 0);
        images.markPurging(PREFIX + first);
        catalog.run(null);
        catalog.run(null);
        assertThat(folder.resolve(first)).doesNotExist();
        assertThat(folder.resolve(second)).hasBinaryContent(bytes);
        assertThat(find(PREFIX + second).trashedAt()).isPositive();
        assertThat(images.lock(List.of(PREFIX + first))).isEmpty();
    }

    @Test
    void publicationCheckDistinguishesTrashedAndMissingFilesWithoutChangingThem() throws Exception {
        var url = catalog.upload(picture(5), "draft.png").url();
        var name = url.substring(PREFIX.length());
        var unknown = PREFIX + UUID.randomUUID() + ".png";
        var paths = List.of(url, unknown, url);
        assertThat(catalog.check(paths)).hasSize(2).containsEntry(url, "ready").containsEntry(unknown, "missing");
        catalog.manage(name, TRASH, 0);
        assertThat(media.read(name, true)).isRegularFile();
        assertThat(catalog.check(paths)).containsEntry(url, "trash");
        catalog.manage(name, RESTORE, 1);
        assertThat(catalog.check(paths)).containsEntry(url, "ready");
        Files.delete(folder.resolve(name));
        assertThat(catalog.check(paths)).containsEntry(url, "missing");
    }

    @Test
    void rolledBackUploadLeavesNoFileOrMetadata() throws Exception {
        var bytes = picture(4);
        var url = transaction.execute(status -> {
            status.setRollbackOnly();
            return assertDoesNotThrow(() -> catalog.upload(bytes, "rollback.png").url());
        });
        assertThat(folder.resolve(url.substring(PREFIX.length()))).doesNotExist();
        assertThat(images.lock(List.of(url))).isEmpty();
    }
}
