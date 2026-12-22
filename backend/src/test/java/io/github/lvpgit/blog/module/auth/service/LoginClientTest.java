package io.github.lvpgit.blog.module.auth.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

class LoginClientTest {
    @ParameterizedTest
    @CsvSource({
        "Windows NT 10.0 Chrome/131 Safari/537 Edg/131, Edge, Windows",
        "Linux Android 14 Chrome/131 Mobile Safari/537, Chrome, Android",
        "iPhone like Mac OS X CriOS/130 Safari/605, Chrome, iOS",
        "iPad like Mac OS X FxiOS/130 Safari/605, Firefox, iPadOS",
        "Macintosh Version/18 Safari/605, Safari, macOS",
        "Linux Android Chrome/130 Safari/537 MicroMessenger/8, 微信, Android"
    })
    void identifiesClientsWithOverlappingNames(String agent, String browser, String os) {
        assertThat(LoginClient.parse(agent)).isEqualTo(new LoginClient(browser, os));
    }

    @Test
    void unknownClientsDoNotEchoTheHeader() {
        var unknown = new LoginClient("未知浏览器", "未知系统");
        assertThat(LoginClient.parse(null)).isEqualTo(unknown);
        assertThat(LoginClient.parse("custom-reader/1.0")).isEqualTo(unknown);
    }
}
