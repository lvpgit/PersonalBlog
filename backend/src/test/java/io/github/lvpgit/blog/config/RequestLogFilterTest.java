package io.github.lvpgit.blog.config;

import java.time.Duration;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.MDC;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.server.observation.ServerRequestObservationContext;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.filter.ServerHttpObservationFilter;

import static org.assertj.core.api.Assertions.*;

@ExtendWith(OutputCaptureExtension.class)
class RequestLogFilterTest {
    private final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/articles/private-id");
    private final MockHttpServletResponse response = new MockHttpServletResponse();

    private void run(Duration threshold, FilterChain chain) throws Exception {
        request.setServletPath(request.getRequestURI());
        request.setQueryString("q=private-search");
        request.addHeader("X-Request-Id", "caller-value");
        var context = new ServerRequestObservationContext(request, response);
        request.setAttribute(ServerHttpObservationFilter.CURRENT_OBSERVATION_CONTEXT_ATTRIBUTE, context);
        context.setPathPattern("/api/articles/{id}");
        new RequestLogFilter(threshold).doFilter(request, response, chain);
    }

    @Test
    void slowLogUsesRouteAndServerGeneratedId(CapturedOutput output) throws Exception {
        run(Duration.ZERO, (req, res) -> {
            String id = response.getHeader("X-Request-Id");
            assertThat(id).isNotBlank().isNotEqualTo("caller-value").isEqualTo(MDC.get("requestId"));
        });
        assertThat(MDC.get("requestId")).isNull();
        assertThat(output.getAll()).contains("慢请求 GET /api/articles/{id} 200")
                .doesNotContain("caller-value", "private-id", "private-search");
    }

    @Test
    void normalRequestsStayQuietAndServerErrorsAreLoggedOnce(CapturedOutput output) throws Exception {
        run(Duration.ofMinutes(1), (req, res) -> response.setStatus(404));
        assertThat(output.getAll()).doesNotContain("请求失败", "慢请求");
        run(Duration.ZERO, (req, res) -> response.setStatus(503));
        assertThat(output.getAll()).containsOnlyOnce("请求失败 GET /api/articles/{id} 503").doesNotContain("慢请求");
    }

    @Test
    void exceptionReportsLocationWithoutMessageAndClearsContext(CapturedOutput output) {
        var error = new IllegalStateException("private-message");
        assertThatThrownBy(() -> run(Duration.ZERO, (req, res) -> { throw error; })).isSameAs(error);
        assertThat(output.getAll()).contains("请求异常", "IllegalStateException", "RequestLogFilterTest.java")
                .doesNotContain("private-message", "private-id", "private-search", "慢请求");
        assertThat(MDC.get("requestId")).isNull();
    }
}
