package io.github.lvpgit.blog.controller;

import java.io.IOException;
import java.security.Principal;

import io.github.lvpgit.blog.service.MediaService;
import jakarta.validation.constraints.Pattern;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class MediaController {
    private final MediaService media;

    MediaController(MediaService media) {
        this.media = media;
    }

    record Image(String url) {}

    @PostMapping("/api/admin/images")
    Image upload(@RequestParam MultipartFile file) throws IOException {
        return new Image(media.upload(file.getInputStream()));
    }

    @GetMapping("/api/media/{name}")
    ResponseEntity<FileSystemResource> read(
            @PathVariable @Pattern(regexp = "[a-f0-9-]{36}\\.(jpg|png|gif)") String name, Principal author) {
        var file = new FileSystemResource(media.read(name, author != null));
        return ResponseEntity.ok().contentType(MediaTypeFactory.getMediaType(name).orElseThrow()).body(file);
    }
}
