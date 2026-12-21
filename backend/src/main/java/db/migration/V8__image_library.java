package db.migration;

import io.github.lvpgit.blog.module.media.ImageLinks;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V8__image_library extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        var db = context.getConnection();
        try (var sql = db.createStatement()) {
            sql.execute("""
                    CREATE TABLE image_upload (
                        url VARCHAR(64) PRIMARY KEY,
                        original_name VARCHAR(255) NOT NULL
                    )
                    """);
            sql.execute("""
                    CREATE TABLE article_image (
                        article_row BIGINT NOT NULL,
                        revision_id BIGINT NOT NULL DEFAULT 0,
                        url VARCHAR(64) NOT NULL,
                        PRIMARY KEY (article_row, revision_id, url),
                        INDEX image_usage (url),
                        FOREIGN KEY (article_row) REFERENCES article(row_id) ON DELETE CASCADE
                    )
                    """);
        }

        // 0 表示当前行（草稿或发布稿），正数指向该行的一次发布。
        try (var sql = db.createStatement();
             var rows = sql.executeQuery("""
                     SELECT row_id, 0, body FROM article WHERE body LIKE '%/api/media/%'
                     UNION ALL
                     SELECT article_row, id, body FROM article_revision WHERE body LIKE '%/api/media/%'
                     """);
             var insert = db.prepareStatement("INSERT INTO article_image (article_row, revision_id, url) VALUES (?, ?, ?)")) {
            while (rows.next()) {
                for (var link : ImageLinks.in(rows.getString(3))) {
                    insert.setLong(1, rows.getLong(1));
                    insert.setLong(2, rows.getLong(2));
                    insert.setString(3, link);
                    insert.addBatch();
                }
            }
            insert.executeBatch();
        }
    }
}
