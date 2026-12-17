package io.github.lvpgit.blog;

import java.sql.DriverManager;
import java.util.List;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ArticleHistoryMigrationTest {
    @Test
    void v7KeepsPublishedAndWithdrawnContentButOmitsDrafts() throws Exception {
        var url = "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE";
        try (var db = DriverManager.getConnection(url, "sa", "");
             var sql = db.createStatement()) {
            Flyway.configure().dataSource(url, "sa", "").target("6").load().migrate();
            sql.executeUpdate("""
                    INSERT INTO article (id, draft, withdrawn, title, summary, body, tags, post_date, changed_at)
                    VALUES ('a', FALSE, FALSE, '甲', '摘要', '发布稿', '[]', '2026-04-01', 100),
                           ('a', TRUE, FALSE, '草稿', '', '修改中', '[]', '2026-04-01', 120),
                           ('b', FALSE, TRUE, '乙', '', '已撤回', '[]', '2026-05-01', 200)
                    """);
            Flyway.configure().dataSource(url, "sa", "").load().migrate();
            try (var rows = sql.executeQuery("SELECT * FROM article_revision ORDER BY title")) {
                assertThat(rows.next()).isTrue();
                assertThat(rows.getObject("published_at")).isNull();
                var first = rows.getString("body");
                assertThat(rows.next()).isTrue();
                assertThat(List.of(first, rows.getString("body"))).containsExactlyInAnyOrder("发布稿", "已撤回");
                assertThat(rows.next()).isFalse();
            }
        }
    }
}
