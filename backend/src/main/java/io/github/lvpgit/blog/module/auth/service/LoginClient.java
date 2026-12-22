package io.github.lvpgit.blog.module.auth.service;

import java.util.Locale;
import java.util.Objects;

// 仅用于识别登录设备，不保留原始 User-Agent。
record LoginClient(String browser, String os) {
    static LoginClient parse(String userAgent) {
        String ua = Objects.toString(userAgent, "").toLowerCase(Locale.ROOT);
        return new LoginClient(browser(ua), os(ua));
    }

    private static String browser(String ua) {
        if (ua.contains("micromessenger/")) return "微信";
        if (ua.contains("edg/") || ua.contains("edga/") || ua.contains("edgios/")) return "Edge";
        if (ua.contains("samsungbrowser/")) return "Samsung Internet";
        if (ua.contains("opr/")) return "Opera";
        if (ua.contains("firefox/") || ua.contains("fxios/")) return "Firefox";
        if (ua.contains("chrome/") || ua.contains("crios/")) return "Chrome";
        if (ua.contains("safari/")) return "Safari";
        return "未知浏览器";
    }

    private static String os(String ua) {
        if (ua.contains("ipad")) return "iPadOS";
        if (ua.contains("iphone") || ua.contains("ipod")) return "iOS";
        if (ua.contains("android")) return "Android";
        if (ua.contains("windows")) return "Windows";
        if (ua.contains("macintosh")) return "macOS";
        if (ua.contains("cros ")) return "ChromeOS";
        if (ua.contains("linux")) return "Linux";
        return "未知系统";
    }
}
