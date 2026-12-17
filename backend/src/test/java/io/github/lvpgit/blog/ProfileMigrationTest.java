package io.github.lvpgit.blog;

import java.sql.DriverManager;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ProfileMigrationTest {
    @Test
    void v5ExperiencesKeepTheirOrderAndTextUntilClassified() throws Exception {
        var url = "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE";
        try (var db = DriverManager.getConnection(url, "sa", "");
             var sql = db.createStatement()) {
            Flyway.configure().dataSource(url, "sa", "").target("5").load().migrate();
            sql.executeUpdate("""
                    INSERT INTO profile (id, name, role, intro, skills, bio, email, github, website)
                    VALUES (1, '小周', '', '', '[]', '', '', '', '')
                    """);
            sql.executeUpdate("""
                    INSERT INTO profile_experience (profile_id, position, period, title, organization, description)
                    VALUES (1, 1, '2022', '后端实习生', '团队', ''), (1, 0, '2023', '软件工程', '学院', '课程项目')
                    """);
            Flyway.configure().dataSource(url, "sa", "").load().migrate();
            try (var row = sql.executeQuery("SELECT * FROM profile_experience ORDER BY position")) {
                assertThat(row.next()).isTrue();
                assertThat(row.getString("type")).isEqualTo("UNCLASSIFIED");
                assertThat(row.getString("title")).isEqualTo("软件工程");
                assertThat(row.getString("description")).isEqualTo("课程项目");
                assertThat(row.next()).isTrue();
                assertThat(row.getString("type")).isEqualTo("UNCLASSIFIED");
                assertThat(row.getString("title")).isEqualTo("后端实习生");
                assertThat(row.next()).isFalse();
            }
        }
    }

    @Test
    void v2ProfileAndProjectReferenceSurviveTheSplit() throws Exception {
        var url = "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE";
        try (var db = DriverManager.getConnection(url, "sa", "");
             var sql = db.createStatement()) {
            Flyway.configure().dataSource(url, "sa", "").target("2").load().migrate();
            sql.executeUpdate("""
                    INSERT INTO project (id, name, status, stack, note, position)
                    VALUES ('demo', 'Demo', '开发中', '[]', '', 0)
                    """);
            sql.executeUpdate("""
                    INSERT INTO portfolio(id, revision, featured_id, profile)
                    VALUES (1, 12, 'demo', '{"name":"小周","role":"开发","intro":"记录项目","skills":["Java","Go"],
                    "bio":"第一行\\n第二行","email":"hello@example.com","github":"https://example.com/github","website":""}')
                    """);
            Flyway.configure().dataSource(url, "sa", "").load().migrate();

            try (var row = sql.executeQuery("SELECT * FROM profile WHERE id = 1")) {
                assertThat(row.next()).isTrue();
                assertThat(row.getString("name")).isEqualTo("小周");
                assertThat(row.getString("role")).isEqualTo("开发");
                assertThat(row.getString("intro")).isEqualTo("记录项目");
                assertThat(row.getString("skills")).isEqualTo("[\"Java\",\"Go\"]");
                assertThat(row.getString("bio")).isEqualTo("第一行\n第二行");
                assertThat(row.getString("email")).isEqualTo("hello@example.com");
                assertThat(row.getString("github")).isEqualTo("https://example.com/github");
                assertThat(row.getString("website")).isEmpty();
                assertThat(row.getString("avatar")).isEmpty();
                assertThat(row.getString("resume")).isEmpty();
            }
            try (var row = sql.executeQuery("SELECT * FROM project WHERE id = 'demo'")) {
                assertThat(row.next()).isTrue();
                assertThat(row.getString("cover")).isEmpty();
                assertThat(row.getBoolean("search_demo")).isFalse();
            }
            try (var row = sql.executeQuery("SELECT * FROM site_setting WHERE id = 1")) {
                assertThat(row.next()).isTrue();
                assertThat(row.getLong("revision")).isEqualTo(12);
                assertThat(row.getString("featured_id")).isEqualTo("demo");
                assertThat(row.getString("name")).isEqualTo("栈边");
            }
        }
    }
}
