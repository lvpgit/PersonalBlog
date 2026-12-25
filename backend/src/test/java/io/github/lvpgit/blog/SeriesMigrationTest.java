package io.github.lvpgit.blog;

import java.sql.DriverManager;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SeriesMigrationTest {
    @Test
    void existingPublishedAndDraftCopiesRemainIndependentAndKeepTheirHistory() throws Exception {
        var url = "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE";
        try (var db = DriverManager.getConnection(url, "sa", "");
             var sql = db.createStatement()) {
            Flyway.configure().dataSource(url, "sa", "").target("10").load().migrate();
            sql.executeUpdate("""
                    INSERT INTO article (row_id, id, draft, title, summary, body, tags, post_date, changed_at)
                    VALUES (1, 'existing', FALSE, '原文', '', '公开', '[]', '2026-06-01', 10),
                           (2, 'existing', TRUE, '修改', '', '草稿', '[]', '2026-06-01', 20)
                    """);
            sql.executeUpdate("""
                    INSERT INTO article_revision (article_row, title, summary, body, tags)
                    VALUES (1, '历史', '', '版本', '[]')
                    """);
            Flyway.configure().dataSource(url, "sa", "").load().migrate();
            try (var rows = sql.executeQuery("SELECT body, series_id, series_position, purge_at, scheduled_at FROM article ORDER BY row_id")) {
                for (var text : new String[]{"公开", "草稿"}) {
                    assertThat(rows.next()).isTrue();
                    assertThat(rows.getString("body")).isEqualTo(text);
                    assertThat(rows.getString("series_id")).isNull();
                    assertThat(rows.getInt("series_position")).isZero();
                    assertThat(rows.getObject("purge_at")).isNull();
                    assertThat(rows.getObject("scheduled_at")).isNull();
                }
                assertThat(rows.next()).isFalse();
            }
            try (var version = sql.executeQuery("SELECT body, series_id, series_name FROM article_revision")) {
                assertThat(version.next()).isTrue();
                assertThat(version.getString("body")).isEqualTo("版本");
                assertThat(version.getString("series_id")).isNull();
                assertThat(version.getString("series_name")).isNull();
            }
        }
    }
}
