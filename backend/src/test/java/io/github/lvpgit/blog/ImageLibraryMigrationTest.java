package io.github.lvpgit.blog;

import java.sql.DriverManager;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ImageLibraryMigrationTest {
    @Test
    void existingDraftPublishedAndHistoricBodiesBecomeSeparateLocations() throws Exception {
        var url = "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE";
        try (var db = DriverManager.getConnection(url, "sa", ""); var sql = db.createStatement()) {
            Flyway.configure().dataSource(url, "sa", "").target("6").load().migrate();
            sql.executeUpdate("""
                    INSERT INTO article (id, draft, title, summary, body, tags, post_date, changed_at)
                    VALUES ('a', FALSE, '甲', '', '/api/media/old.jpg', '[]', '2026-04-01', 10),
                           ('a', TRUE, '乙', '', '/api/media/draft.gif /api/media/cv.pdf', '[]', '2026-04-01', 20)
                    """);
            Flyway.configure().dataSource(url, "sa", "").target("7").load().migrate();
            sql.executeUpdate("UPDATE article SET body = '/api/media/new.png /api/media/new.png' WHERE draft = FALSE");
            Flyway.configure().dataSource(url, "sa", "").load().migrate();
            try (var rows = sql.executeQuery("SELECT url, revision_id FROM article_image ORDER BY url")) {
                for (String key : new String[] {"draft.gif", "new.png", "old.jpg"}) {
                    assertThat(rows.next()).isTrue();
                    assertThat(rows.getString(1)).isEqualTo("/api/media/" + key);
                    assertThat(rows.getLong(2) > 0).isEqualTo(key.equals("old.jpg"));
                }
                assertThat(rows.next()).isFalse();
            }
        }
    }
}
