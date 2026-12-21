package io.github.lvpgit.blog.common.exception;

public class ContentException extends RuntimeException {
    public enum Reason { INVALID, NOT_FOUND, CONFLICT }

    public final Reason reason;

    public ContentException(Reason reason, String message) {
        super(message);
        this.reason = reason;
    }
}
