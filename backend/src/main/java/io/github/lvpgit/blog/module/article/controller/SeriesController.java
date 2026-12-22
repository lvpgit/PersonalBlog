package io.github.lvpgit.blog.module.article.controller;

import java.util.List;

import io.github.lvpgit.blog.common.exception.ContentException;
import io.github.lvpgit.blog.module.article.dto.SeriesDetail;
import io.github.lvpgit.blog.module.article.entity.Series;
import io.github.lvpgit.blog.module.article.service.SeriesService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
public class SeriesController {
    private final SeriesService series;

    SeriesController(SeriesService series) {
        this.series = series;
    }

    @GetMapping("/api/series/{id}")
    SeriesDetail detail(@PathVariable String id) {
        return series.detail(id);
    }

    @GetMapping("/api/admin/series")
    List<Series> list() {
        return series.list();
    }

    @GetMapping("/api/admin/series/counts")
    List<SeriesDetail.Counts> counts() {
        return series.counts();
    }

    @GetMapping("/api/admin/series/{id}/chapters")
    List<SeriesDetail.ManagedChapter> chapters(@PathVariable String id) {
        return series.managedChapters(id);
    }

    @GetMapping("/api/admin/series/candidates")
    SeriesDetail.Candidates candidates(@RequestParam(defaultValue = "") @Size(max = 120) String q,
                                       @RequestParam(defaultValue = "1") @Positive int page) {
        return series.candidates(q.strip(), page);
    }

    @GetMapping("/api/admin/series/{id}/preview")
    SeriesDetail.Navigation preview(@PathVariable String id, @RequestParam String article) {
        return series.navigation(id, article);
    }

    record Save(@Pattern(regexp = "[a-z0-9-]{1,64}") String id, @NotBlank @Size(max = 64) String name,
                @NotNull @Size(max = 300) String summary, Long revision) {}

    @PutMapping("/api/admin/series")
    Series save(@Valid @RequestBody Save request) {
        if (request.id() != null && request.revision() == null) {
            throw new ContentException(ContentException.Reason.INVALID, "编辑专栏需要提供版本号。");
        }
        return series.save(request.id(), request.name(), request.summary(), request.id() == null ? 0 : request.revision());
    }

    record Order(@NotNull List<@NotBlank String> before,
                 @NotNull List<@NotNull @Pattern(regexp = "[a-z0-9-]{1,64}") String> ids) {}

    @PutMapping("/api/admin/series/{id}/chapters")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void arrange(@PathVariable String id, @Valid @RequestBody Order request) {
        series.arrange(id, request.before(), request.ids());
    }

    @DeleteMapping("/api/admin/series/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String id, @RequestParam long revision) {
        series.delete(id, revision);
    }
}
