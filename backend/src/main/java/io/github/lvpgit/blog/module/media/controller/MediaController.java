package io.github.lvpgit.blog.module.media.controller;

import java.io.IOException;
import java.util.List;
import java.util.Map;

import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.media.dto.ImageCache;
import io.github.lvpgit.blog.module.media.dto.ImageUpload;
import io.github.lvpgit.blog.module.media.dto.LibraryImage;
import io.github.lvpgit.blog.module.media.service.ImageCatalog;
import io.github.lvpgit.blog.module.media.service.MediaService;
import io.github.lvpgit.blog.module.statistics.service.StatsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class MediaController {
    private final MediaService media;
    private final ImageCatalog catalog;
    private final StatsService stats;

    MediaController(MediaService media, ImageCatalog catalog, StatsService stats) {
        this.catalog = catalog;
        this.media = media;
        this.stats = stats;
    }

    record Upload(String url) {}
    record Change(@NotNull ImageCatalog.Action action, @NotNull @PositiveOrZero Long version) {}

    record ImageCheck(@NotNull @Size(min = 1, max = 100)
                      List<@NotNull @Pattern(regexp = ImageLinks.PREFIX + ImageLinks.FILE) String> paths) {}

    @PostMapping("/api/admin/images/check")
    Map<String, String> check(@Valid @RequestBody ImageCheck request) {
        return catalog.check(request.paths());
    }

    @GetMapping("/api/admin/images")
    List<LibraryImage> images(@RequestParam(defaultValue = "false") boolean includeTrash) throws IOException {
        return catalog.list(includeTrash);
    }

    @PostMapping("/api/admin/images/{name}/actions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void manage(@PathVariable @Pattern(regexp = ImageLinks.FILE) String name, @Valid @RequestBody Change change) throws IOException {
        catalog.manage(name, change.action(), change.version());
    }

    @GetMapping("/api/admin/images/cache")
    ImageCache cache() throws IOException {
        return media.cache(false);
    }

    @DeleteMapping("/api/admin/images/cache")
    ImageCache clearCache() throws IOException {
        return media.cache(true);
    }

    @GetMapping(value = "/api/admin/images/{name}/thumbnail", produces = "image/png")
    Resource thumbnail(@PathVariable @Pattern(regexp = ImageLinks.FILE) String name) throws IOException {
        return media.thumbnail(name);
    }

    @PostMapping("/api/admin/images")
    ImageUpload upload(@RequestParam MultipartFile file) throws IOException {
        return catalog.upload(file.getBytes(), file.getOriginalFilename());
    }

    @PostMapping("/api/admin/resumes")
    Upload resume(@RequestParam MultipartFile file) throws IOException {
        return new Upload(media.uploadResume(file.getBytes()));
    }

    @GetMapping("/api/media/{name}")
    ResponseEntity<Resource> read(
            @PathVariable @Pattern(regexp = "[a-f0-9-]{36}\\.(jpg|png|gif|pdf)") String name,
            @RequestParam(required = false) Integer w, HttpServletRequest request) throws IOException {
        boolean author = request.isUserInRole("AUTHOR");
        var file = media.read(name, author, w);
        var response = ResponseEntity.ok().contentType(MediaTypeFactory.getMediaType(name).orElseThrow());
        if (name.endsWith(".pdf")) {
            response.header("Content-Disposition", "attachment; filename=\"resume.pdf\"");
            if (!author && request.getMethod().equals("GET") && request.getHeader("Range") == null) {
                stats.download();
            }
        } else if (w != null && !author) {
            // 浏览器复用前必须回源。Spring 在上方权限检查通过后才会按 ETag 返回 304。
            response.cacheControl(CacheControl.noCache().cachePrivate().mustRevalidate())
                    .eTag(name + "-v1-" + w);
        }
        return response.body(file);
    }
}
