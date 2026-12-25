package io.github.lvpgit.blog.module.statistics.service;

import java.time.LocalDate;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("test")
class TestDailyVisitors implements DailyVisitors {
    private final Set<String> seen = ConcurrentHashMap.newKeySet();

    @Override
    public boolean firstVisit(LocalDate date, String visitor) {
        return seen.add(date + ":" + visitor);
    }
}
