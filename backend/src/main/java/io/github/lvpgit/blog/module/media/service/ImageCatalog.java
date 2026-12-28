package io.github.lvpgit.blog.module.media.service;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.media.dto.ImageUpload;
import io.github.lvpgit.blog.module.media.dto.LibraryImage;
import io.github.lvpgit.blog.module.media.mapper.ImageMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import static io.github.lvpgit.blog.common.exception.ContentException.Reason.*;
import static io.github.lvpgit.blog.module.media.ImageLinks.PREFIX;
import static java.nio.file.LinkOption.NOFOLLOW_LINKS;
import static java.util.stream.Collectors.*;

@Service
public class ImageCatalog implements ApplicationRunner {
    public enum Action { TRASH, RESTORE, PURGE }

    private final ImageMapper images;
    private final Path uploads;
    private final TransactionTemplate transaction;

    public ImageCatalog(@Value("${blog.uploads}") Path uploads, ImageMapper images, PlatformTransactionManager manager) {
        this.uploads = uploads;
        this.images = images;
        this.transaction = new TransactionTemplate(manager);
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    // 旧库的同图可能有多个地址。只补摘要，保留原文件、名称和各自的引用。
    @Override
    @Transactional(rollbackFor = IOException.class)
    public void run(ApplicationArguments args) throws IOException {
        if (!Files.isDirectory(uploads)) return;
        images.lockUpload();
        var records = images.uploads().stream().collect(toMap(ImageMapper.Upload::url, item -> item));
        for (var record : records.values()) {
            if (record.purging()) finishPurge(record.url());
        }
        try (var files = Files.newDirectoryStream(uploads)) {
            for (Path file : files) {
                String name = file.getFileName().toString();
                String url = PREFIX + name;
                if (!ImageLinks.isUpload(url)) continue;
                var record = records.get(url);
                if ((record != null && record.sha256() != null) || !Files.isRegularFile(file, NOFOLLOW_LINKS)) continue;
                String hash;
                try (var input = new DigestInputStream(Files.newInputStream(file, NOFOLLOW_LINKS), sha256())) {
                    input.transferTo(OutputStream.nullOutputStream());
                    hash = HexFormat.of().formatHex(input.getMessageDigest().digest());
                }
                if (record == null) images.remember(url, name, hash);
                else images.index(url, hash);
            }
        }
    }

    @Transactional(rollbackFor = IOException.class)
    public ImageUpload upload(byte[] bytes, String originalName) throws IOException {
        String extension = ImageVariants.extension(bytes);
        String hash = HexFormat.of().formatHex(sha256().digest(bytes));
        images.lockUpload();
        for (var existing : images.duplicates(hash)) {
            if (!Files.isRegularFile(original(existing.url()), NOFOLLOW_LINKS)) continue;
            if (existing.trashedAt() != null) {
                throw new ContentException(CONFLICT, "相同图片「" + existing.name() + "」已在回收站，请先恢复。");
            }
            return new ImageUpload(existing.url(), true, images.isPublic(existing.url()));
        }

        String key = UUID.randomUUID() + extension;
        String url = PREFIX + key;
        String name = originalName == null ? "" : originalName.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1);
        images.remember(url, name.isBlank() ? key : name.substring(0, Math.min(name.length(), 255)), hash);
        store(uploads.resolve(key), bytes);
        return new ImageUpload(url, false, false);
    }

    private void store(Path file, byte[] bytes) throws IOException {
        Files.createDirectories(uploads);
        // 写完才出现正式文件名，启动时不会把中断的上传补录成原图。
        Path part = Files.createTempFile(uploads, "upload-", ".tmp");
        try {
            Files.write(part, bytes);
            Files.move(part, file, StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(part);
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_ROLLED_BACK) return;
                try {
                    Files.deleteIfExists(file);
                } catch (IOException error) {
                    throw new UncheckedIOException(error);
                }
            }
        });
    }

    @Transactional(readOnly = true)
    public List<LibraryImage> list(boolean includeTrash) throws IOException {
        var usages = images.usages().stream().collect(groupingBy(LibraryImage.Usage::url));
        var result = new ArrayList<LibraryImage>();
        for (var item : images.uploads()) {
            if (item.purging() || !includeTrash && item.trashedAt() != null) continue;
            try {
                var info = Files.readAttributes(original(item.url()), BasicFileAttributes.class, NOFOLLOW_LINKS);
                if (!info.isRegularFile()) continue;
                result.add(new LibraryImage(item.url(), item.name(), info.size(), info.lastModifiedTime().toMillis(),
                        usages.getOrDefault(item.url(), List.of()), item.version(), item.trashedAt()));
            } catch (NoSuchFileException missing) {
                // 旧备份中缺少的文件和并发删除的文件不列入可选图片。
            }
        }
        result.sort(Comparator.comparingLong(LibraryImage::uploadedAt).reversed().thenComparing(LibraryImage::url));
        return result;
    }

    // 作者能预览回收站里的原图，能打开图片不代表可以把它写进文章。
    public Map<String, String> check(List<String> paths) {
        var states = new HashMap<String, String>();
        paths.forEach(path -> states.put(path, "missing"));
        for (var image : images.find(paths)) {
            if (!image.purging() && Files.isRegularFile(original(image.url()), NOFOLLOW_LINKS)) {
                states.put(image.url(), image.trashedAt() == null ? "ready" : "trash");
            }
        }
        return states;
    }

    public void manage(String name, Action action, long version) throws IOException {
        String url = PREFIX + name;
        transaction.executeWithoutResult(status -> {
            var rows = images.lock(List.of(url));
            if (rows.isEmpty()) throw new ContentException(NOT_FOUND, "图片不存在。");
            var image = rows.getFirst();
            boolean inTrash = image.trashedAt() != null;
            if (image.version() != version || image.purging() || inTrash != (action != Action.TRASH)) {
                throw new ContentException(CONFLICT, "图片状态已改变，请刷新图片库。");
            }
            if (action != Action.RESTORE && images.referenced(url)) {
                throw new ContentException(CONFLICT, "图片仍有引用，请刷新图片库查看引用位置。");
            }
            switch (action) {
                case TRASH -> images.setTrash(url, System.currentTimeMillis());
                case RESTORE -> {
                    if (!Files.isRegularFile(original(url), NOFOLLOW_LINKS)) throw new ContentException(NOT_FOUND, "原图不存在。");
                    images.setTrash(url, null);
                }
                case PURGE -> images.markPurging(url);
            }
        });
        // 删除意图提交后才能移除原图。中途停机时，下次启动只继续已确认的删除。
        if (action == Action.PURGE) finishPurge(url);
    }

    private Path original(String url) {
        if (!ImageLinks.isUpload(url)) throw new ContentException(INVALID, "无效的图片地址。");
        return uploads.resolve(url.substring(PREFIX.length()));
    }

    private void finishPurge(String url) throws IOException {
        Path file = original(url);
        if (Files.isRegularFile(file, NOFOLLOW_LINKS)) Files.deleteIfExists(file);
        ImageVariants.remove(file);
        images.forget(url);
    }
}
