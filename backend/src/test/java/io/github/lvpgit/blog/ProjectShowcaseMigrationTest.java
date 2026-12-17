package io.github.lvpgit.blog;

import java.sql.DriverManager;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ProjectShowcaseMigrationTest {
    @Test
    void existingProjectsKeepTheirVisibilityAndOutcomeWithoutInventingMetricsOrALead() throws Exception {
        var url = "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE";
        try (var db = DriverManager.getConnection(url, "sa", "");
             var sql = db.createStatement()) {
            Flyway.configure().dataSource(url, "sa", "").target("8").load().migrate();
            sql.executeUpdate("""
                    INSERT INTO project (id, name, status, stack, note, position, outcome, hidden)
                    VALUES ('existing', '既有项目', '已完成', '[]', '旧版介绍', 4, '旧版成果', TRUE)
                    """);
            Flyway.configure().dataSource(url, "sa", "").load().migrate();
            try (var row = sql.executeQuery("SELECT * FROM project WHERE id = 'existing'")) {
                assertThat(row.next()).isTrue();
                assertThat(row.getString("outcome")).isEqualTo("旧版成果");
                assertThat(row.getBoolean("hidden")).isTrue();
                assertThat(row.getString("lead_article_id")).isEmpty();
                assertThat(row.getString("metrics")).isNull();
            }
        }
    }
}
