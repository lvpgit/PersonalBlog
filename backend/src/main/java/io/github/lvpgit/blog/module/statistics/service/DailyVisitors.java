package io.github.lvpgit.blog.module.statistics.service;

import java.time.LocalDate;

public interface DailyVisitors {
    boolean firstVisit(LocalDate date, String visitor);
}
