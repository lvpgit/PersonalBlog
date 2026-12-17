package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import tools.jackson.databind.json.JsonMapper;

// 在 MySQL 和 H2 上使用相同的 JSON 解析逻辑。未填过资料的站点保持空表。
public class V4__extract_profile extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        try (var query = connection.createStatement();
             var rows = query.executeQuery("SELECT id, profile FROM site_setting WHERE profile IS NOT NULL");
             var insert = connection.prepareStatement("""
                     INSERT INTO profile(id, name, role, intro, skills, bio, email, github, website)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                     """)) {
            while (rows.next()) {
                var data = JsonMapper.shared().readTree(rows.getString("profile"));
                insert.setInt(1, rows.getInt("id"));
                insert.setString(2, data.required("name").asString());
                insert.setString(3, data.path("role").asString(""));
                insert.setString(4, data.path("intro").asString(""));
                insert.setString(5, data.required("skills").toString());
                insert.setString(6, data.path("bio").asString(""));
                insert.setString(7, data.path("email").asString(""));
                insert.setString(8, data.path("github").asString(""));
                insert.setString(9, data.path("website").asString(""));
                insert.executeUpdate();
            }
        }
        try (var statement = connection.createStatement()) {
            statement.execute("ALTER TABLE site_setting DROP COLUMN profile");
        }
    }
}
