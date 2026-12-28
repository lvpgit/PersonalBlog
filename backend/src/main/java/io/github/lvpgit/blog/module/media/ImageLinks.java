package io.github.lvpgit.blog.module.media;

import java.util.List;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;

public final class ImageLinks {
    public static final String PREFIX = "/api/media/";
    public static final String FILE = "[a-f0-9-]{36}\\.(jpg|png|gif)";
    public static final String OPTIONAL = "(?:" + PREFIX + FILE + ")?";
    private static final Pattern UPLOAD = Pattern.compile(PREFIX + FILE);
    private static final Pattern LINK = Pattern.compile(PREFIX + "[a-z0-9-]{1,36}\\.(jpg|png|gif)");

    private ImageLinks() {}

    public static boolean isUpload(String url) {
        return UPLOAD.matcher(url).matches();
    }

    // 同一份正文多次出现相同地址，只算一个引用位置。
    public static List<String> in(String body) {
        return LINK.matcher(body).results().map(MatchResult::group).distinct().toList();
    }
}
