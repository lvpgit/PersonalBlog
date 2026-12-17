-- H2 自带 JSON_ARRAY，补充 MySQL 的标签包含查询。
CREATE ALIAS IF NOT EXISTS JSON_CONTAINS FOR "io.github.lvpgit.blog.JsonFunctions.contains";
