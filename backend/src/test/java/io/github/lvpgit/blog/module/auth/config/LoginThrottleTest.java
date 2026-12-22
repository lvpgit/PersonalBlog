package io.github.lvpgit.blog.module.auth.config;

import java.io.IOException;
import java.time.Clock;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import io.github.lvpgit.blog.module.auth.service.AccountEvent;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static io.github.lvpgit.blog.module.auth.entity.AccountActivity.Type.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIOException;
import static org.mockito.Mockito.*;

class LoginThrottleTest {
    private final Clock clock = mock(Clock.class);
    private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    private final LoginThrottle filter = new LoginThrottle(new TestLoginAttempts(clock), events);
    private final FilterChain failure = (request, response) -> ((MockHttpServletResponse) response).setStatus(401);
    private final FilterChain success = (request, response) -> ((MockHttpServletResponse) response).setStatus(204);

    private MockHttpServletResponse login(String name, FilterChain authentication) throws Exception {
        var request = new MockHttpServletRequest("POST", "/api/login");
        request.setParameter("username", name);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, authentication);
        return response;
    }

    @Test
    void onlyNamesLongerThan64CodePointsAreRejectedBeforeAuthentication() throws Exception {
        var name = "𠮷".repeat(64);
        assertThat(login(" " + name + " ", success).getStatus()).isEqualTo(204);
        assertThat(login(name + "a", success).getStatus()).isEqualTo(401);
    }

    @Test
    void authenticationErrorsReleaseTheSlotWithoutCountingAFailure() throws Exception {
        for (int i = 0; i < 4; i++) login("author", failure);
        assertThatIOException().isThrownBy(() -> login("author", (request, response) -> {
            throw new IOException("interrupted");
        }));
        assertThat(login("author", success).getStatus()).isEqualTo(204);
    }

    @Test
    void cooldownIsRecordedOnceOnTheFifthFailureEvenWhenRetried() throws Exception {
        for (int i = 0; i < 5; i++) login("author", failure);
        assertThat(login("author", success).getStatus()).isEqualTo(429);
        assertThat(login("author", failure).getStatus()).isEqualTo(429);
        var recorded = ArgumentCaptor.forClass(AccountEvent.class);
        verify(events, times(5)).publishEvent(recorded.capture());
        assertThat(recorded.getAllValues()).extracting(AccountEvent::type)
                .containsExactly(LOGIN_FAILED, LOGIN_FAILED, LOGIN_FAILED, LOGIN_FAILED, LOGIN_LIMITED);
    }

    @Test
    void cooldownIsSharedAcrossSessionsAndDoesNotExtendOnRetry() throws Exception {
        for (int i = 0; i < 5; i++) assertThat(login(" author ", failure).getStatus()).isEqualTo(401);
        var blocked = login("author", success);
        assertThat(blocked.getStatus()).isEqualTo(429);
        assertThat(blocked.getHeader("Retry-After")).isEqualTo("60");
        assertThat(login("other", success).getStatus()).isEqualTo(204);

        when(clock.millis()).thenReturn(59_900L);
        assertThat(login("author", failure).getHeader("Retry-After")).isEqualTo("1");
        when(clock.millis()).thenReturn(60_000L);
        assertThat(login("author", success).getStatus()).isEqualTo(204);
    }

    @Test
    void oldFailuresAndFailuresBeforeSuccessDoNotCount() throws Exception {
        for (int i = 0; i < 4; i++) login("author", failure);
        when(clock.millis()).thenReturn(300_000L);
        for (int i = 0; i < 4; i++) assertThat(login("author", failure).getStatus()).isEqualTo(401);
        assertThat(login("author", success).getStatus()).isEqualTo(204);
        assertThat(login("author", failure).getStatus()).isEqualTo(401);
        assertThat(login("author", success).getStatus()).isEqualTo(204);
    }

    @Test
    void pendingChecksReserveCapacityWithoutBlockingOtherAccounts() throws Exception {
        var started = new CountDownLatch(5);
        var release = new CountDownLatch(1);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            try {
                for (int i = 0; i < 5; i++) pool.submit(() -> login("author", (request, response) -> {
                    started.countDown();
                    try {
                        release.await();
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                }));
                assertThat(started.await(5, TimeUnit.SECONDS)).isTrue();
                assertThat(login("author", success).getStatus()).isEqualTo(429);
                assertThat(login("other", success).getStatus()).isEqualTo(204);
            } finally {
                release.countDown();
            }
        }
        assertThat(login("author", success).getStatus()).isEqualTo(204);
    }
}
