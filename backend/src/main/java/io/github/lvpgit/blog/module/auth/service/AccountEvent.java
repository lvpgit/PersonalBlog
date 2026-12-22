package io.github.lvpgit.blog.module.auth.service;

import io.github.lvpgit.blog.module.auth.entity.AccountActivity.Type;
import jakarta.servlet.http.HttpServletRequest;

// 事件只携带分类后的设备信息，不传递请求、账号输入或会话标识。
public record AccountEvent(Type type, String browser, String os, int affectedSessions) {
    public static AccountEvent from(Type type, HttpServletRequest request) {
        return from(type, request, 0);
    }

    public static AccountEvent from(Type type, HttpServletRequest request, int affectedSessions) {
        var client = LoginClient.parse(request.getHeader("User-Agent"));
        return new AccountEvent(type, client.browser(), client.os(), affectedSessions);
    }
}
