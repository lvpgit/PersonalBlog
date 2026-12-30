package io.github.lvpgit.blog.bootstrap;

import org.flywaydb.core.Flyway;

/** 发布前只校验镜像中的迁移，不启动应用、定时任务或执行 migrate。 */
public final class SchemaCheck {
    public static void main(String[] args) {
        var env = System.getenv();
        var url = "jdbc:mysql://%s:%s/%s?allowPublicKeyRetrieval=true"
                .formatted(env.get("MYSQL_HOST"), env.get("MYSQL_PORT"), env.get("MYSQL_DATABASE"));
        Flyway.configure()
                .dataSource(url, env.get("MYSQL_USER"), env.get("MYSQL_PASSWORD"))
                .validateMigrationNaming(true)
                .ignoreMigrationPatterns(new String[0])
                .load()
                .validate();
    }
}
