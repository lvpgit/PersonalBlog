package io.github.lvpgit.blog.module.auth.service;

import io.github.lvpgit.blog.module.auth.entity.AccountActivity;
import io.github.lvpgit.blog.module.auth.mapper.AccountActivityMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static io.github.lvpgit.blog.module.auth.entity.AccountActivity.Type.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AccountActivityTest {
    @Autowired AccountActivityService activity;
    @Autowired ApplicationEventPublisher events;
    @Autowired JdbcTemplate jdbc;

    @Test
    void publishesOnlyDeviceLabelsAndKeepsPagesStableAcrossNewLogins() {
        var request = new MockHttpServletRequest();
        request.addHeader("User-Agent", "Mozilla/5.0 (Android) Chrome/120.0 EdgA/120.0");
        var event = AccountEvent.from(LOGIN_FAILED, request);
        for (int i = 0; i < 21; i++) events.publishEvent(event);

        var page = activity.recent(null);
        assertThat(page.items()).hasSize(20).allSatisfy(item -> {
            assertThat(item.type()).isEqualTo(LOGIN_FAILED);
            assertThat(item.browser()).isEqualTo("Edge");
            assertThat(item.os()).isEqualTo("Android");
            assertThat(item.occurredAt()).isNotNull();
        });
        assertThat(page.hasMore()).isTrue();
        assertThat(page.items()).extracting(AccountActivity::id).isSortedAccordingTo(java.util.Comparator.reverseOrder());
        long cursor = page.items().getLast().id();
        events.publishEvent(AccountEvent.from(OTHERS_REVOKED, request, 3));
        var last = activity.recent(cursor);
        assertThat(last.items()).singleElement().satisfies(item -> assertThat(item.id()).isLessThan(cursor));
        assertThat(last.hasMore()).isFalse();
        assertThat(activity.recent(null).items().getFirst().affectedSessions()).isEqualTo(3);
    }

    @Test
    void expiredActivityIsHiddenBeforePhysicalCleanup() {
        for (var days : new int[] { -31, -29 }) {
            jdbc.update("""
                    INSERT INTO account_activity (occurred_at, event_type, browser, os)
                    VALUES (TIMESTAMPADD(DAY, ?, CURRENT_TIMESTAMP(3)), 'LOGIN_SUCCESS', 'Firefox', 'Linux')
                    """, days);
        }
        var recent = activity.recent(null);
        assertThat(recent.items()).hasSize(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM account_activity", Long.class)).isEqualTo(2);
        activity.purge();
        activity.purge();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM account_activity", Long.class)).isEqualTo(1);
        assertThat(activity.recent(null)).isEqualTo(recent);
    }

    @Test
    void activityWriteFailureDoesNotInterruptTheAccountOperation() {
        var mapper = mock(AccountActivityMapper.class);
        doThrow(new DataAccessResourceFailureException("unavailable")).when(mapper)
                .insert(PASSWORD_CHANGED, "Edge", "Windows", 0);
        var service = new AccountActivityService(mapper);
        assertThatCode(() -> service.record(new AccountEvent(PASSWORD_CHANGED, "Edge", "Windows", 0)))
                .doesNotThrowAnyException();
    }
}
