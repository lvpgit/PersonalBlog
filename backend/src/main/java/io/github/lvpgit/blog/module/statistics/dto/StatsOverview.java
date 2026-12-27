package io.github.lvpgit.blog.module.statistics.dto;

import java.time.LocalDate;
import java.util.List;

public record StatsOverview(long total, List<Day> days, List<Day> previousDays, List<Rank> articles, List<Rank> projects) {
    public record Day(LocalDate date, long views, long about, long downloads, Long visitors,
                      long articleViews, long projectViews) {}
    public record Rank(String id, String title, long views, long previousViews) {}
}
