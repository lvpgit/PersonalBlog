package io.github.lvpgit.blog.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.availability.ApplicationAvailabilityBean;
import org.springframework.boot.availability.AvailabilityChangeEvent;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;

class ReadinessFilterTest {
    private final ApplicationAvailabilityBean availability = new ApplicationAvailabilityBean();
    private final ReadinessFilter filter = new ReadinessFilter(availability);

    @Test
    void gatesBusinessRequestsAndProbeOnTheSameLifecycleEvent() throws Exception {
        assertThat(status("/api/portfolio")).isEqualTo(503);
        assertThat(status("/api/ready")).isEqualTo(503);
        availability.onApplicationEvent(new AvailabilityChangeEvent<>(this, ReadinessState.ACCEPTING_TRAFFIC));
        assertThat(status("/api/ready")).isEqualTo(204);
        assertThat(status("/api/portfolio")).isEqualTo(200);
        availability.onApplicationEvent(new AvailabilityChangeEvent<>(this, ReadinessState.REFUSING_TRAFFIC));
        assertThat(status("/api/portfolio")).isEqualTo(503);
    }

    private int status(String path) throws Exception {
        var request = new MockHttpServletRequest("GET", path);
        request.setServletPath(path);
        var response = new MockHttpServletResponse();
        var chain = new MockFilterChain();
        filter.doFilter(request, response, chain);
        assertThat(chain.getRequest() != null).isEqualTo(response.getStatus() == 200);
        return response.getStatus();
    }
}
