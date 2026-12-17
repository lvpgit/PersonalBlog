package io.github.lvpgit.blog;

import tools.jackson.databind.ObjectMapper;

public class JsonFunctions {
    private static final ObjectMapper JSON = new ObjectMapper();

    public static boolean contains(String tags, String candidate) {
        return JSON.readTree(tags).valueStream().anyMatch(JSON.readTree(candidate).get(0)::equals);
    }
}
