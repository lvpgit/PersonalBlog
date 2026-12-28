package io.github.lvpgit.blog.module.media.controller;

import java.io.IOException;
import java.util.List;

import io.github.lvpgit.blog.module.media.ImageLinks;
import io.github.lvpgit.blog.module.media.dto.LibraryImage;
import io.github.lvpgit.blog.module.media.service.MediaService;
import io.github.lvpgit.blog.module.statistics.service.StatsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.Pattern;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class MediaController {
    private final MediaService media;
    private final StatsService stats;

    MediaController(MediaService media, StatsService stats) {
        this.media = media;
        this.stats = stats;
    }

    record Upload(String url) {}

    @GetMapping("/api/admin/images")
    List<LibraryImage> images() throws IOException {
        return media.library();
    }

    @GetMapping(value = "/api/admin/images/{name}/thumbnail", produces = "image/png")
    FileSystemResource thumbnail(@PathVariable @Pattern(regexp = ImageLinks.FILE) String name) throws IOException {
        return new FileSystemResource(media.thumbnail(name));
    }

    @PostMapping("/api/admin/images")
    Upload upload(@RequestParam MultipartFile file) throws IOException {
        return new Upload(media.upload(file.getBytes(), file.getOriginalFilename()));
    }

    @PostMapping("/api/admin/resumes")
    Upload resume(@RequestParam MultipartFile file) throws IOException {
        return new Upload(media.uploadResume(file.getBytes()));
    }

    @GetMapping("/api/media/{name}")
    ResponseEntity<FileSystemResource> read(
            @PathVariable @Pattern(regexp = "[a-f0-9-]{36}\\.(jpg|png|gif|pdf)") String name,
            @RequestParam(required = false) Integer w, HttpServletRequest request) throws IOException {
        boolean author = request.isUserInRole("AUTHOR");
        var file = new FileSystemResource(media.read(name, author, w));
        var response = ResponseEntity.ok().contentType(MediaTypeFactory.getMediaType(name).orElseThrow());
        if (name.endsWith(".pdf")) {
            response.header("Content-Disposition", "attachment; filename=\"resume.pdf\"");
            if (!author && request.getMethod().equals("GET") && request.getHeader("Range") == null) {
                stats.download();
            }
        } else if (w != null && !author) {
            // 浏览器复用前必须回源。Spring 在上方权限检查通过后才会按 ETag 返回 304。
            response.cacheControl(CacheControl.noCache().cachePrivate().mustRevalidate())
                    .eTag(file.getFilename() + "-" + file.lastModified());
        }
        return response.body(file);
    }
}
